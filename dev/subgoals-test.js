// Sub-goals (saved as milestones), the "parts" measure, card bars, nearest deadline. usage: node subgoals-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const H = 3600000;
const tasks = [
  T('a1', 'Seminar 3 integrale', { dueDay: day(0), timeSpent: 2 * H, timeSpentOnDay: { [day(-1)]: 2 * H } }),
  T('a2', 'Teste vechi AM', { dueDay: day(1), created: 2 }),
  T('a3', 'Limite si serii', { isDone: true, doneOn: Date.now(), dueDay: day(-1), timeSpent: H, timeSpentOnDay: { [day(-1)]: H }, created: 3 }),
  T('e1', 'Recapitulare AM', { dueDay: day(20), created: 4 }),
  T('l1', 'Matrici', { dueDay: day(2), created: 5 }),
  T('x1', 'Fara sub-goal', { created: 6 }),
  T('q1', 'Eseu', { projectId: 'p2', dueDay: day(0) }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Matematica: trec AM și ALGA', theme: { primary: '#3f51b5' } }, { id: 'p2', title: 'Spaniolă B2', theme: { primary: '#e91e63' } }];
const store = {
  settings: JSON.stringify({ dailyLimitMin: 240, weekendLimitMin: 240, weekStart: 1 }),
  // saved out of date order on purpose
  goal_p1: JSON.stringify({ deadline: day(45), startDay: day(-20), category: 'Study', priority: 1,
    milestones: [{ id: 'mE', title: 'Examen AM', date: day(45) }, { id: 'mA', title: 'Atestare AM', date: day(3) }, { id: 'mX', title: 'Examen ALGA', date: day(25) }, { id: 'mL', title: 'Atestare ALGA', date: day(6) }],
    taskMs: { a1: 'mA', a2: 'mA', a3: 'mA', e1: 'mE', l1: 'mL' }, measure: { type: 'hours', total: 110, weekly: 10 } }),
  goal_p2: JSON.stringify({ deadline: day(60), startDay: day(-5), milestones: [{ id: 'mS', title: 'Test oral', date: day(-2) }], taskMs: {}, measure: { type: 'tasks', total: 0, weekly: 0 } }),
};
const calls = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { calls.push(['update', id, u]); Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async o => { const id = 'n' + tasks.length; tasks.push(T(id, o.title, { projectId: o.projectId, dueDay: o.dueDay || null, timeEstimate: o.timeEstimate || 0, created: 50 + tasks.length })); calls.push(['add', o]); return id; },
  startTracking: async id => { calls.push(['track', id]); }, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = s => (q(s) ? q(s).textContent.replace(/\s+/g, ' ') : '');
  const ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const G = id => JSON.parse(store['goal_' + id]), M = (id, mid) => G(id).milestones.find(m => m.id === mid);
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  await wait(300);
  const openGoal = async id => { q('[data-tab=goals]').click(); await wait(40); q('.goal-card[data-id=' + id + ']').click(); await wait(60); };
  const card = mid => q('.sg[data-sg="' + mid + '"]');
  const popSubmit = async () => { ev(q('.pop form'), 'submit'); await wait(80); };

  // Goals page card: segmented bar and nearest deadline
  q('[data-tab=goals]').click(); await wait(60);
  ok('card bar: one segment per sub-goal', qa('.goal-card[data-id=p1] .sgb-s').length === 4);
  ok('card bar: next highlighted, none done yet', qa('.goal-card[data-id=p1] .sgb-s.nx').length === 1 && !q('.goal-card[data-id=p1] .sgb-s.on') && /0 \/ 4 sub-goals · Atestare AM in 3 days/.test(txt('.goal-card[data-id=p1] .sgb')), txt('.goal-card[data-id=p1] .sgb'));
  ok('card date line: nearest sub-goal first, final as second line', /3 days left · Atestare AM/.test(txt('.goal-card[data-id=p1] .gc-near')) && /Final: .* · 45 days/.test(txt('.goal-card[data-id=p1] .gc-final')), txt('.goal-card[data-id=p1] .gc-days'));
  ok('late sub-goal shown as "2 days late" (round 6: amber or grey, never red)', !q('.goal-card[data-id=p2] .gc-near.danger') && /Test oral · 2 days late/.test(txt('.goal-card[data-id=p2] .gc-near')), txt('.goal-card[data-id=p2] .gc-days'));
  ok('card date popover still edits the goal start/deadline', (() => { q('.goal-card[data-id=p1] [data-act=card-dl]').click(); return !!q('.pop [data-dl]') && q('.pop [data-dl]').value === day(45); })());
  doc.body.dispatchEvent(new w.MouseEvent('mousedown', { bubbles: true })); await wait(20);

  // Customize cards: Sub-goals tick (default on), Comments tick (default off)
  q('[data-act=card-custom]').click(); await wait(40);
  ok('customize has Sub-goals (on) and Comments (off)', q('.modal [data-k=sg]').checked === true && q('.modal [data-k=cm]').checked === false);
  q('.modal [data-k=sg]').checked = false; q('.modal [data-s]').click(); await wait(80);
  ok('unticking Sub-goals hides the bar', !q('.goal-card .sgb') && JSON.parse(store.settings).cards.show.sg === false);
  q('[data-act=card-custom]').click(); await wait(40); q('.modal [data-k=sg]').checked = true; q('.modal [data-s]').click(); await wait(80);
  ok('ticking it again shows the bar', !!q('.goal-card[data-id=p1] .sgb'));

  // goal page section
  await openGoal('p1');
  const sec = q('.sg-sec'), hero = q('.g-hero'), add = q('#qa');
  ok('section sits below the timeline and above "Add a task"', !!sec && !!(hero.compareDocumentPosition(sec) & 4) && !!(sec.compareDocumentPosition(add) & 4));
  ok('cards in date order', qa('.sg-grid .sg .sg-title').map(e => e.textContent).join('|') === 'Atestare AM|Atestare ALGA|Examen ALGA|Examen AM', qa('.sg .sg-title').map(e => e.textContent).join('|'));
  ok('pills: Next, Not started, Not started, Not started', qa('.sg-grid .sg-pill').map(e => e.textContent).join('|') === 'Next|Not started|Not started|Not started', qa('.sg-pill').map(e => e.textContent).join('|'));
  ok('progress from linked tasks and hours', /1 of 3 tasks done · 3h tracked/.test(txt('.sg[data-sg=mA] .sg-num')) && card('mA').querySelector('.fill').style.width === '33%', txt('.sg[data-sg=mA] .sg-num'));
  ok('date line "in 3 days"', /in 3 days/.test(txt('.sg[data-sg=mA] .sg-date')));
  ok('timeline: nearest sub-goal highlighted (r7, replaces the header box)', /Atestare AM/.test(txt('.mt-l.next')) && /in 3 days/.test(txt('.mt-l.next em')) && /Deadline .* · 45 days/.test(txt('.mt-end.r')), txt('.mt-l.next') + ' | ' + txt('.mt-end.r'));
  ok('sub-goal count over the timeline "0 of 4 done" (r7, was a tile)', /Sub-goals\s*0 of 4 done/.test(txt('.mt-cnt')), txt('.mt-cnt'));
  ok('old checkpoints card is gone', !/Checkpoints/.test(doc.body.textContent) && !/milestone/i.test(txt('#view')), (txt('#view').match(/.{30}milestone.{30}/i) || [''])[0]);
  ok('week plan select says "no sub-goal"', qa('select[data-ms] option[value=""]').every(o => o.textContent === 'no sub-goal') && qa('select[data-ms]').length > 0 && q('#qa-ms option').textContent === 'no sub-goal');

  // tasks list: toggle, tick, play
  card('mA').querySelector('[data-act=sg-tasks]').click(); await wait(40);
  ok('task list opens with its 3 tasks', card('mA').querySelectorAll('.sg-row').length === 3);
  card('mA').querySelector('[data-act=track][data-id=a1]').click(); await wait(40);
  ok('play starts the timer', calls.some(c => c[0] === 'track' && c[1] === 'a1'));
  const cb = card('mA').querySelector('input[data-done=a2]'); cb.checked = true; ev(cb, 'change'); await wait(80);
  ok('tick completes the task', tasks.find(t => t.id === 'a2').isDone === true && calls.some(c => c[0] === 'update' && c[1] === 'a2' && c[2].isDone === true));
  ok('list stays open after the redraw, progress updated', card('mA').querySelectorAll('.sg-row').length === 3 && /2 of 3 tasks done/.test(txt('.sg[data-sg=mA] .sg-num')));
  const cb2 = card('mA').querySelector('input[data-done=a2]'); cb2.checked = false; ev(cb2, 'change'); await wait(80);

  // mark done without open tasks
  card('mX').querySelector('[data-act=ms-done]').click(); await wait(80);
  ok('no open tasks: done at once, no question', M('p1', 'mX').done === day(0) && !q('.modal'));
  ok('toast with Undo', /Sub-goal done: "Examen ALGA"/.test(txt('.toast')) && !!q('.toast button'));
  q('.toast button').click(); await wait(80);
  ok('undo opens it again', !M('p1', 'mX').done);

  // mark done with open tasks: "Just the sub-goal"
  card('mA').querySelector('[data-act=ms-done]').click(); await wait(60);
  ok('open tasks: asks first', /Mark its 2 open tasks done too/.test(txt('.modal')) && /Just the sub-goal/.test(txt('.modal')));
  q('.modal [data-one]').click(); await wait(100);
  ok('"Just the sub-goal" leaves the tasks open', M('p1', 'mA').done === day(0) && !tasks.find(t => t.id === 'a1').isDone && !tasks.find(t => t.id === 'a2').isDone);
  ok('done one collapses into "Done (1)"', !card('mA') && /Done \(1\)/.test(txt('.sg-donerow')) && /Atestare AM/.test(txt('.sg-dchip')));
  ok('the next one becomes Next', q('.sg[data-sg=mL] .sg-pill').textContent === 'Next');
  ok('timeline highlight moves on to the next sub-goal (r7)', /Atestare ALGA/.test(txt('.mt-l.next')) && /in 6 days/.test(txt('.mt-l.next')), txt('.mt-l.next'));
  // reopen from the Done row
  q('[data-act=sg-done-open]').click(); await wait(40);
  ok('Done row expands', !!card('mA') && /Reopen/.test(txt('.sg[data-sg=mA] .sg-acts')));
  card('mA').querySelector('[data-act=ms-done]').click(); await wait(80);
  ok('Reopen clears done', !M('p1', 'mA').done && /open again/.test(txt('.toast')));

  // mark done with open tasks: also the tasks
  card('mA').querySelector('[data-act=ms-done]').click(); await wait(60);
  q('.modal [data-all]').click(); await wait(150);
  ok('"Mark its tasks done too" finishes the tasks', M('p1', 'mA').done === day(0) && tasks.find(t => t.id === 'a1').isDone && tasks.find(t => t.id === 'a2').isDone, JSON.stringify(calls.slice(-3)));
  q('.toast button').click(); await wait(150);
  ok('undo reopens the sub-goal and the tasks', !M('p1', 'mA').done && !tasks.find(t => t.id === 'a1').isDone && !tasks.find(t => t.id === 'a2').isDone);

  // add sub-goal
  q('#ms-new-title').value = 'Recuperare seminar'; q('#ms-new-date').value = day(10); ev(q('#ms-add'), 'submit'); await wait(80);
  const nm = G('p1').milestones.find(m => m.title === 'Recuperare seminar');
  ok('sub-goal added', !!nm && nm.date === day(10));
  ok('placed by date', qa('.sg-grid .sg .sg-title').map(e => e.textContent).indexOf('Recuperare seminar') === 2, qa('.sg .sg-title').map(e => e.textContent).join('|'));

  // add a task to a sub-goal
  card(nm.id).querySelector('[data-act=sg-add-task]').click(); await wait(40);
  q('.pop [data-t]').value = 'Refac seminar 3'; q('.pop [data-min]').value = '45'; q('.pop [data-d]').value = day(4); await popSubmit(); await wait(150);
  const nt = tasks.find(t => t.title === 'Refac seminar 3');
  ok('task created with day and estimate', !!nt && nt.dueDay === day(4) && nt.timeEstimate === 45 * 60000);
  ok('task linked to the sub-goal', nt && G('p1').taskMs[nt.id] === nm.id, JSON.stringify(G('p1').taskMs));
  ok('card shows it', /0 of 1 task done/.test(txt('.sg[data-sg="' + nm.id + '"] .sg-num')));

  // rename
  card(nm.id).querySelector('[data-act=sg-rename]').click(); await wait(40);
  q('.pop [data-v]').value = 'Recuperare seminar 3'; await popSubmit();
  ok('rename saved', M('p1', nm.id).title === 'Recuperare seminar 3' && /Recuperare seminar 3/.test(txt('.sg[data-sg="' + nm.id + '"] .sg-title')));
  // date change
  card(nm.id).querySelector('[data-act=sg-date]').click(); await wait(40);
  q('.pop [data-v]').value = day(30); await popSubmit();
  ok('date change saved and reordered', M('p1', nm.id).date === day(30) && qa('.sg-grid .sg .sg-title').map(e => e.textContent).indexOf('Recuperare seminar 3') === 3);
  // note
  card(nm.id).querySelector('[data-act=sg-note]').click(); await wait(40);
  q('.pop [data-v]').value = 'Sala 404'; await popSubmit();
  ok('note saved', M('p1', nm.id).note === 'Sala 404' && /Sala 404/.test(txt('.sg[data-sg="' + nm.id + '"] .sg-note')));

  // delete with undo (tasks stay, unlinked)
  card(nm.id).querySelector('[data-act=ms-del]').click(); await wait(80);
  ok('delete removes it and unlinks its task', !M('p1', nm.id) && !G('p1').taskMs[nt.id] && tasks.some(t => t.id === nt.id));
  q('.toast button').click(); await wait(80);
  ok('undo brings it back with the link', !!M('p1', nm.id) && G('p1').taskMs[nt.id] === nm.id);

  // the timeline tick uses the same logic (asks because of open tasks)
  q('.mt-l [data-act=ms-done][data-id=mA]').click(); await wait(60);
  ok('timeline tick asks about open tasks too', /Mark its 2 open tasks done too/.test(txt('.modal')));
  q('.modal [data-x]').click(); await wait(40);
  ok('cancel changes nothing', !M('p1', 'mA').done);

  // 'parts' measure
  const ty = q('#g-type'); ty.value = 'parts'; ev(ty, 'change'); await wait(100);
  ok('"Sub-goals completed" saved, weekly target field hidden', G('p1').measure.type === 'parts' && !q('#g-weekly') && !q('#g-total'));
  // mA 1/3, mL 0/1, mX 0 tasks, nm 0/1, mE 0/1 -> (1/3)/5 = 6.7%
  let s = w.__gcTest.status('p1');
  ok('parts percentage = average over sub-goals', s.total === 5 && Math.abs(s.value - 1 / 3) < 1e-9 && s.pct === 7, JSON.stringify(s));
  card('mX').querySelector('[data-act=ms-done]').click(); await wait(80);
  s = w.__gcTest.status('p1');
  ok('a done sub-goal counts in full', Math.abs(s.value - 4 / 3) < 1e-9 && s.pct === 27 && s.expected != null, JSON.stringify(s));
  ok('progress text in sub-goals', /1\.3 \/ 5 sub-goals/.test(txt('#g-summary')), txt('.gh-tiles'));
  ok('timeline count "1 of 5 done" (r7)', /1 of 5 done/.test(txt('.mt-cnt')));

  // all done -> suggest completing the goal
  for (const id of ['mA', 'mL', 'mE', nm.id]) {
    const c = card(id); if (!c) continue; c.querySelector('[data-act=ms-done]').click(); await wait(60);
    if (q('.modal [data-one]')) { q('.modal [data-one]').click(); await wait(80); }
  }
  ok('all done: calm suggestion to complete the goal', G('p1').milestones.every(m => m.done) && /All sub-goals are done/.test(txt('.sg-all')) && !!q('.sg-all [data-act=goal-done]'));
  ok('parts at 100%', w.__gcTest.status('p1').pct === 100);
  // reopen the two exams for the Today checks
  for (const id of ['mE', 'mL']) { if (!card(id)) { q('[data-act=sg-done-open]').click(); await wait(40); } card(id).querySelector('[data-act=ms-done]').click(); await wait(80); }
  ok('reopened two from the Done list', !M('p1', 'mE').done && !M('p1', 'mL').done);

  // Today: card bar, nearest deadline, Next deadlines tick
  q('[data-tab=today]').click(); await wait(80);
  ok('Today card shows the sub-goal bar', qa('.gd[data-id=p1] .sgb-s').length === 5 && qa('.gd[data-id=p1] .sgb-s.on').length === 3, txt('.gd[data-id=p1] .sgb'));
  ok('Today card: nearest sub-goal first, final second', /6 days left · Atestare ALGA/.test(txt('.gd[data-id=p1] .gd-days')) && /Final: .* · 45 days/.test(txt('.gd[data-id=p1] .gd-days small')), txt('.gd[data-id=p1] .gd-days'));
  ok('Today late sub-goal shown (round 6: never red)', /Test oral · 2 days late/.test(txt('.gd[data-id=p2] .gd-near')) && !q('.gd[data-id=p2] .gd-near.danger'), txt('.gd[data-id=p2] .gd-days'));
  ok('exam countdown counts to the next sub-goal', /Atestare ALGA/.test(txt('.ex-strip')) && /Final:/.test(txt('.ex-strip')), txt('.ex-strip'));
  const dlTick = q('.dl-strip [data-act=ms-done][data-id=mL]');
  ok('Next deadlines lists the sub-goal with a tick', !!dlTick);
  dlTick.click(); await wait(60);
  ok('Next deadlines tick asks about open tasks (same logic)', /Mark its 1 open task done too/.test(txt('.modal')));
  q('.modal [data-one]').click(); await wait(100);
  ok('…and marks it done', M('p1', 'mL').done === day(0) && !q('.dl-strip [data-id=mL]'));
  q('.gd[data-id=p1] .sgb-ok').click(); await wait(60);
  ok('Today card tick uses the same logic', /Examen AM/.test(txt('.modal')) && /open task/.test(txt('.modal')));
  q('.modal [data-x]').click(); await wait(40);
  q('[data-act=tv-custom]').click(); await wait(40);
  q('[data-h=sg]').checked = false; q('[data-s]').click(); await wait(80);
  ok('Today "Sub-goals on goal cards" can be hidden', !q('.gd .sgb'));

  // planner markers still published
  const hd = JSON.parse(w.localStorage.getItem('gcHostData') || '{}');
  ok('host markers include sub-goal dates', hd.markers && (hd.markers[day(45)] || []).some(m => m.k === 'm' && m.title === 'Examen AM'));
  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
