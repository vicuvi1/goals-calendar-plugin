// Round 7: the goal page timeline and header. usage: node r7-timeline-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const H = 3600000;
const tasks = [
  T('a', 'Grammar unit', { dueDay: day(1), timeSpent: 2 * H, timeSpentOnDay: { [day(-1)]: 2 * H } }),
  T('b', 'Listening', { dueDay: day(2) }),
  T('c', 'Old essay', { isDone: true, doneOn: Date.now() - 86400000 }),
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
    taskMs: { a: 'm1', b: 'm1' }, measure: { type: 'hours', total: 100, weekly: 5 }, priority: 2 }),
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

  // old data loads, nothing new is added to it
  const g0 = w.__gcTest.r7.goal('p1');
  ok('old goal loads without the new optional fields', !('tlNotes' in g0) && !('tlStages' in g0) && g0.milestones.length === 4);

  // header: no days box, 4 numbers, badge tooltip, dates as text, 3 main buttons + More
  ok('the separate "days left" box is gone', !q('.gh-days'));
  ok('4 numbers: Done so far, This week, Needed per week, Open tasks', qa('.gh-tiles .gh-tile > .small:first-child').map(e => e.textContent).join('|') === 'Done so far|This week|Needed per week|Open tasks', qa('.gh-tile').map(e => txt(e)).join(' / '));
  ok('"Should be at" lives in the badge tooltip', /Should be at \d+% by today, you are at \d+%/.test((q('.gq .badge') || {}).title || ''), (q('.gq .badge') || {}).title);
  ok('3 main buttons, the rest under More', qa('.gh-acts > button').map(b => b.dataset.act).join(',') === 'goal-done,r8-plan-menu,goal-log' && !!q('.gh-acts details.r7-more summary'), qa('.gh-acts > button').map(b => b.dataset.act).join(','));
  ok('More holds another deadline, colour, copy, park, pause, archive', ['what-if', 'goal-look', 'goal-copy', 'toggle-park', 'fx-pause', 'archive-goal'].every(a => !!q('.r7-menu [data-act=' + a + ']')));
  const dt = q('.gq-dt');
  ok('start and deadline shown as text "… → …"', dt && /→/.test(dt.textContent) && !q('.gq').classList.contains('r7-open'));
  dt.click(); await wait(20);
  ok('click turns the text into the date fields', q('.gq').classList.contains('r7-open') && doc.activeElement === q('#g-start') && q('.gq-dt').getAttribute('aria-expanded') === 'true');
  const dl = q('#g-deadline'); dl.value = day(70); ev(dl, 'change'); await wait(80);
  ok('changing the deadline there saves it and updates the text', G('p1').deadline === day(70) && /→/.test(txt('.gq-dt')) && q('.gq').classList.contains('r7-open'));
  key(q('#g-deadline'), 'Escape'); await wait(20);
  ok('Escape closes the fields and gives focus back to the text', !q('.gq').classList.contains('r7-open') && doc.activeElement === q('.gq-dt'));

  // the line
  ok('one label per dated sub-goal, full names (no cut text)', qa('.mt-l').length === 4 && /without being cut/.test(txt('.mt-l[data-id=m1]')));
  ok('sub-goal count over the line', /Sub-goals 1 of 4 done/.test(txt('.mt-cnt')), txt('.mt-cnt'));
  ok('month ticks and names', qa('.mt-tk').length >= 2 && qa('.mt-mo').length >= 1, qa('.mt-tk').length + ' ' + qa('.mt-mo').length);
  ok('a clear Today label', txt('.mt-today-l') === 'Today' && !!q('.mt-today'));
  ok('states: done with a tick, late, next, upcoming', !!q('.mt-m.done svg') && !!q('.mt-m.late[data-id=mL]') && !!q('.mt-m.next[data-id=m1]') && !!q('.mt-m.up[data-id=m2]'));
  ok('the next one says "in 12 days"', /in 12 days/.test(txt('.mt-l.next em')), txt('.mt-l.next'));
  ok('the late one says how late', /3 days late/.test(txt('.mt-l.late')), txt('.mt-l.late'));
  ok('deadline end shows the days left', /Deadline .* · 70 days/.test(txt('.mt-end.r')), txt('.mt-end.r'));
  ok('a diamond fills by its own progress (2 of 4 h = 50%)', q('.mt-m[data-id=m1]').style.getPropertyValue('--f') === '50%', q('.mt-m[data-id=m1]').getAttribute('style'));
  ok('stages between sub-goals, "Stage 1" by default', qa('.mt-sgn').length === 5 && txt('.mt-sgn[data-i="0"]') === 'Stage 1');
  ok('no horizontal scroll box any more', !/overflow-x/.test(q('.mt-box').getAttribute('style') || '') && !q('.mt[style*=min-width]'));

  // add a sub-goal from the line (the button is the keyboard way; clicking the line opens the same box)
  q('[data-act=r7-add]').click(); await wait(30);
  let pop = q('.pop.r7-card, .pop .r7-card');
  ok('Add to the line opens a small box with name and date', !!pop && !!q('.pop [data-k=t]') && q('.pop [data-k=d]').value === day(0));
  q('.pop [data-k=t]').value = 'Speaking club'; q('.pop [data-k=d]').value = day(20); ev(q('.pop form'), 'submit'); await wait(80);
  ok('new sub-goal saved on that date', G('p1').milestones.some(m => m.title === 'Speaking club' && m.date === day(20)) && /Speaking club/.test(txt('.mt')) && /added on/.test(txt('.toast')));
  q('.toast button').click(); await wait(80);
  ok('Undo takes it away again', !G('p1').milestones.some(m => m.title === 'Speaking club'));
  const pct0 = w.__gcTest.status('p1').pct;
  q('.mt-hit').click(); await wait(30);
  ok('clicking the line opens the box too', !!q('.pop [data-x=note]'));
  q('.pop [data-k=t]').value = 'exam booked'; q('.pop [data-k=d]').value = day(5); q('.pop [data-x=note]').click(); await wait(80);
  ok('"Add as a note" stores a light note, not a sub-goal', (G('p1').tlNotes || []).length === 1 && G('p1').tlNotes[0].text === 'exam booked' && G('p1').milestones.length === 4);
  ok('the note is a dot and a small label on the line', !!q('.mt-nd') && txt('.mt-ndl') === 'exam booked');
  ok('notes do not change progress', w.__gcTest.status('p1').pct === pct0);
  q('.mt-ndl').click(); await wait(30);
  q('.pop [data-x=del]').click(); await wait(80);
  ok('a note can be removed (and the field goes away when empty)', !('tlNotes' in G('p1')));
  q('.toast button').click(); await wait(80);
  ok('...with Undo', (G('p1').tlNotes || []).length === 1);

  // stages
  q('.mt-sgn[data-i="1"]').click(); await wait(30);
  q('.pop [data-k=t]').value = 'Grammar'; ev(q('.pop form'), 'submit'); await wait(80);
  ok('a stage can be renamed', G('p1').tlStages && G('p1').tlStages.mL === 'Grammar' && txt('.mt-sgn[data-i="1"]') === 'Grammar', JSON.stringify(G('p1').tlStages));
  q('.mt-sgn[data-i="1"]').click(); await wait(30);
  q('.pop [data-k=t]').value = ''; ev(q('.pop form'), 'submit'); await wait(80);
  ok('empty name goes back to "Stage 2"', !('tlStages' in G('p1')) && txt('.mt-sgn[data-i="1"]') === 'Stage 2');

  // the sub-goal card
  q('.mt-l[data-id=m2] .mt-lt').click(); await wait(30);
  ok('clicking a sub-goal opens its card', !!q('.pop .r7-card[data-id=m2]') && q('.pop [data-k=t]').value === 'Mock exam');
  q('.pop [data-k=t]').value = 'Mock exam 1'; q('.pop [data-k=d]').value = day(31); q('.pop [data-k=h]').value = '6'; ev(q('.pop form'), 'submit'); await wait(80);
  let m2 = G('p1').milestones.find(m => m.id === 'm2');
  ok('rename, new date and hours target saved', m2.title === 'Mock exam 1' && m2.date === day(31) && m2.hours === 6, JSON.stringify(m2));
  q('.toast button').click(); await wait(80);
  m2 = G('p1').milestones.find(m => m.id === 'm2');
  ok('...and Undo puts it back', m2.title === 'Mock exam' && m2.date === day(30) && !m2.hours, JSON.stringify(m2));
  q('.mt-m[data-id=m1]').click(); await wait(30);
  ok('the card lists its tasks', qa('.pop [data-r7done]').length === 2 && /needs/.test(txt('.pop')), txt('.pop'));
  const cb = q('.pop [data-r7done=b]'); cb.checked = true; ev(cb, 'change'); await wait(80);
  ok('a task can be ticked off from the card', tasks.find(t => t.id === 'b').isDone === true);
  if (q('.toast button')) { q('.toast button').click(); await wait(80); }
  ok('...and un-ticked with Undo', tasks.find(t => t.id === 'b').isDone === false);
  q('.mt-m[data-id=m2]').click(); await wait(30);
  q('.pop [data-x=del]').click(); await wait(80);
  ok('delete from the card', !G('p1').milestones.some(m => m.id === 'm2') && /deleted/.test(txt('.toast')));
  q('.toast button').click(); await wait(80);
  ok('...with Undo', G('p1').milestones.some(m => m.id === 'm2'));
  q('.mt-m[data-id=m2]').click(); await wait(30);
  q('.pop [data-x=done]').click(); await wait(80);
  ok('mark done from the card', !!G('p1').milestones.find(m => m.id === 'm2').done && !!q('.mt-m.done[data-id=m2]'));
  q('.toast button').click(); await wait(80);

  // moving the date: drag uses the same save as this; arrow keys on a focused diamond
  const nd = w.__gcTest.r7.needPerWeek('p1', 'm1', day(26));
  ok('needed per week for a sub-goal follows its date', nd && Math.abs(nd.need - 2) < 1e-9 && nd.perWeek < w.__gcTest.r7.needPerWeek('p1', 'm1', day(12)).perWeek, JSON.stringify(nd));
  await w.__gcTest.r7.setDate('p1', 'm1', day(15)); await wait(60);
  ok('moving a sub-goal saves the day and tells what it now needs', G('p1').milestones.find(m => m.id === 'm1').date === day(15) && /moved to [A-Z][a-z]{2}, .* It now needs .* a week/.test(txt('.toast')), txt('.toast'));
  q('.toast button').click(); await wait(80);
  ok('...with Undo', G('p1').milestones.find(m => m.id === 'm1').date === day(12));
  let dm = q('.mt-m[data-id=m1]'); dm.focus();
  key(dm, 'ArrowRight'); key(dm, 'ArrowRight'); key(dm, 'ArrowRight', { shiftKey: true });
  ok('arrow keys move it on the line before saving', G('p1').milestones.find(m => m.id === 'm1').date === day(12) && !q('.mt-tip').hidden);
  { const wd = new Date(day(21) + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' }); ok('the moving date says its weekday too', txt('.mt-tip').indexOf(wd + ',') >= 0 || txt('.mt-tip').indexOf(wd) >= 0, txt('.mt-tip')); }
  await wait(1100);
  ok('then save once: +1 +1 +7 days', G('p1').milestones.find(m => m.id === 'm1').date === day(21) && doc.activeElement && doc.activeElement.dataset.id === 'm1', G('p1').milestones.find(m => m.id === 'm1').date);
  q('.toast button').click(); await wait(80);

  // ongoing goal: no deadline box, the dates text says so
  await openGoal('p2');
  ok('ongoing goal: dates text says ongoing, 3 numbers, no line without sub-goals', /→ ongoing/.test(txt('.gq-dt')) && qa('.gh-tile').length === 3 && !q('.mt-box'));
  ok('no <i> in the new parts', !q('.mt i, .gq i, .r7-menu i'));
  ok('no script errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})();
