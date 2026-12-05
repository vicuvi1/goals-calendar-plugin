// Round 17: the goal page timeline cards (placement, close button, Escape, focus, task rows, phone sheet) and the stage-name rule. usage: node r17-test.js <index.html>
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
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  await wait(300);
  const openGoal = async id => { q('[data-tab=goals]').click(); await wait(40); q('[data-act=open-goal][data-id=' + id + ']').click(); await wait(80); };
  await openGoal('p1');

  const T17 = w.__gcTest.r17;

  // ----- the sub-goal card -----
  const dm1 = q('.mt-m[data-id=m1]'); dm1.focus(); dm1.click(); await wait(30);
  let pop = q('.pop');
  ok('the card is the wider round 17 card', !!pop && pop.classList.contains('r17-pop') && !!pop.querySelector('.r17-card.r7-card[data-id=m1]'));
  ok('focus moves into the card, on the name field', doc.activeElement === pop.querySelector('[data-k=t]'), doc.activeElement && doc.activeElement.outerHTML.slice(0, 80));
  const x = pop.querySelector('.r17-hd [data-x=close]');
  ok('a close button at the top right with a name', !!x && x.getAttribute('aria-label') === 'Close' && x === pop.querySelector('.r17-hd').lastElementChild);
  ok('fields in a grid: name full width, date and hours target side by side', !!pop.querySelector('.r17-grid > .r17-full [data-k=t]') && pop.querySelectorAll('.r17-grid > label:not(.r17-full)').length === 2 && !!pop.querySelector('.r17-grid [data-k=d]') && !!pop.querySelector('.r17-grid [data-k=h]'));
  const rows = qa('.pop .r17-tl > .r17-tr');
  ok('one row per task: tick, full title (also on hover), date on the right', rows.length === 4 && rows.every(r => r.children.length === 3 && r.children[0].matches('input[type=checkbox][data-r7done]') && r.children[1].classList.contains('r17-tt') && r.children[2].classList.contains('r17-td')));
  const rd = rows.find(r => r.querySelector('[data-r7done=d]'));
  ok('the long title is whole in the row and in its tooltip', /baremul$/.test(rd.querySelector('.r17-tt').textContent) && /baremul$/.test(rd.querySelector('.r17-tt').title));
  ok('a task with a time shows the day and the time', /· \d{1,2}:\d{2}/.test(rd.querySelector('.r17-td').textContent), rd.querySelector('.r17-td').textContent);
  const re = rows.find(r => r.querySelector('[data-r7done=e]'));
  ok('done tasks are muted with their tick, after the open ones', re.classList.contains('done') && re.querySelector('input').checked && rows.indexOf(re) === 3);
  const bt = qa('.pop .r17-btns > button');
  ok('buttons: Save first (primary), Delete last as a quiet text button', bt[0].classList.contains('btn-primary') && /Save/.test(bt[0].textContent) && bt[bt.length - 1].dataset.x === 'del' && bt[bt.length - 1].classList.contains('r17-del') && bt.some(b => b.dataset.x === 'ai') && bt.some(b => b.dataset.x === 'done'));
  x.click(); await wait(20);
  ok('× closes the card and focus goes back to the diamond', !q('.pop') && doc.activeElement === q('.mt-m[data-id=m1]'));
  q('.mt-m[data-id=m1]').click(); await wait(30);
  key(q('.pop [data-k=t]'), 'Escape'); await wait(20);
  ok('Escape closes it too, focus back on the diamond', !q('.pop') && doc.activeElement === q('.mt-m[data-id=m1]'));
  // a click on the label opens the same card; focus returns to what was clicked
  q('.mt-l[data-id=m1] .mt-lt').click(); await wait(30);
  ok('the label opens the same card', !!q('.pop .r17-card[data-id=m1]'));
  key(q('.pop [data-k=t]'), 'Escape'); await wait(20);
  ok('...and gives focus back to the label', doc.activeElement === q('.mt-l[data-id=m1] .mt-lt'));
  // saving still works (round 7 behaviour kept)
  q('.mt-m[data-id=m2]').click(); await wait(30);
  q('.pop [data-k=h]').value = '5'; ev(q('.pop form'), 'submit'); await wait(80);
  ok('Save still saves (hours target 5)', G('p1').milestones.find(m => m.id === 'm2').hours === 5 && !q('.pop'));
  q('.toast button').click(); await wait(80);

  // ----- the other cards on the line get the same frame -----
  q('[data-act=r7-add]').click(); await wait(30);
  ok('"Add on the line": same card, close button, focus on the name', q('.pop').classList.contains('r17-pop') && q('.pop').classList.contains('r17-sm') && !!q('.pop [data-x=close]') && doc.activeElement === q('.pop [data-k=t]'));
  q('.pop [data-x=close]').click(); await wait(20);
  ok('...× closes it', !q('.pop'));
  q('.mt-sgn[data-i="1"]').click(); await wait(30);
  ok('stage name card: same frame', q('.pop').classList.contains('r17-pop') && !!q('.pop [data-x=close]'));
  key(q('.pop [data-k=t]'), 'Escape'); await wait(20);
  ok('...Escape closes it', !q('.pop'));

  // ----- phone: a sheet at the bottom -----
  Object.defineProperty(w, 'innerWidth', { configurable: true, value: 390 });
  q('.mt-m[data-id=m1]').click(); await wait(30);
  ok('on a phone the card is a full-width sheet (no left/top set)', q('.pop').classList.contains('r17-sheet') && !q('.pop').style.left && !q('.pop').style.top);
  key(q('.pop [data-k=t]'), 'Escape'); await wait(20);
  Object.defineProperty(w, 'innerWidth', { configurable: true, value: 1024 });

  // ----- placement math: next to the diamond, inside the goal card and the window -----
  const win = { left: 8, right: 1992, top: 8, bottom: 992 }, card = { left: 200, right: 1800, top: 130, bottom: 760 };
  const A = (x, y) => ({ left: x - 11, right: x + 11, top: y - 11, bottom: y + 11 });
  const inside = (R, w2, h2, B) => R.left >= B.left && R.left + w2 <= B.right && R.top >= B.top && R.top + (R.maxH || h2) <= B.bottom;
  let R = T17.fit(A(368, 485), 400, 230, card, win);
  ok('fits below in the goal card: below, centred on the diamond, arrow on it', R.side === 'below' && R.left === 168 + 32 && inside(R, 400, 230, card) && R.left + R.arrow === 368, JSON.stringify(R));
  R = T17.fit(A(210, 485), 400, 230, card, win);
  ok('near the left edge it is pushed inside the goal card; the arrow stays on the card edge nearest the diamond', R.left === 200 && R.arrow === 18, JSON.stringify(R));
  R = T17.fit(A(1795, 485), 400, 230, card, win);
  ok('near the right edge it is kept inside too', R.left === 1400 && R.left + R.arrow === 1782 && R.left + 400 <= 1800, JSON.stringify(R));
  R = T17.fit(A(900, 600), 400, 300, card, win);
  ok('no room below inside the goal card → above, inside it', R.side === 'above' && inside(R, 400, 300, card) && R.top + 300 <= 589, JSON.stringify(R));
  R = T17.fit(A(900, 400), 400, 480, card, win);
  ok('too tall for the goal card → the window, below', R.side === 'below' && inside(R, 400, 480, win) && R.maxH == null, JSON.stringify(R));
  R = T17.fit(A(900, 500), 400, 700, card, { left: 8, right: 1358, top: 8, bottom: 792 });
  ok('taller than both sides of the window → the roomier side with a max height', R.side === 'above' && R.maxH > 0 && R.top >= 8 && R.top + R.maxH <= 500 - 11, JSON.stringify(R));
  R = T17.fit(A(60, 300), 340, 200, { left: 10, right: 380, top: 0, bottom: 900 }, { left: 8, right: 382, top: 8, bottom: 836 });
  ok('a goal card narrower than the card: the window holds it', R.left >= 8 && R.left + 340 <= 382, JSON.stringify(R));
  for (const cx of [20, 300, 990, 1700, 1980]) { const r = T17.fit(A(cx, 300), 400, 250, card, win); if (!(r.left >= 8 && r.left + 400 <= 1992 && r.arrow >= 18 && r.arrow <= 382)) { ok('always inside the window, arrow on the card (x ' + cx + ')', false, JSON.stringify(r)); } }
  ok('always inside the window, arrow on the card (sweep)', true);

  // ----- stage names above the line: Today first -----
  let F = T17.stageFit({ l: 300, r: 700 }, 60, { l: 100, r: 150 });
  ok('far from Today: centred in its stretch', !F.hide && F.l === 470 && F.w === 60 && !F.cut, JSON.stringify(F));
  F = T17.stageFit({ l: 80, r: 360 }, 60, { l: 190, r: 250 });
  ok('under Today: moves to the roomier side, clear of Today', !F.hide && F.l >= 254 && F.l + F.w <= 357, JSON.stringify(F));
  F = T17.stageFit({ l: 180, r: 260 }, 60, { l: 190, r: 250 });
  ok('no room beside Today: hidden (the tooltip keeps the name)', F.hide === true, JSON.stringify(F));
  F = T17.stageFit({ l: 100, r: 152 }, 90, null);
  ok('a stretch a bit short for the name: shortened, not hidden', !F.hide && F.cut && F.w === 46, JSON.stringify(F));
  F = T17.stageFit({ l: 100, r: 130 }, 90, null);
  ok('a stretch far too short: hidden', F.hide === true, JSON.stringify(F));
  F = T17.stageFit({ l: 0, r: 120 }, 40, { l: 50, r: 70 });
  ok('a short name fits in a small room next to Today', !F.hide && (F.l + F.w <= 46 || F.l >= 74), JSON.stringify(F));

  ok('no errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
