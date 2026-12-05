// "Plan a goal with an AI": the parser against what AI chats really answer, the dialog, and half-finished creation.
// At the end: the other fixes of 2.13.1 (unit shown as text in "Get back on course", Undo after a refresh, saving after a failed refresh, a refused tick).
// usage: node dev/ai-plan-test.js [index.html]   (needs jsdom, like the other tests)
const { JSDOM, VirtualConsole } = require('jsdom'); const fs = require('fs'); const path = require('path');
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'index.html'), 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const X = '"><img class=xss src=x><b class=xss>x</b>';
let tasks = [], projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Old goal', theme: {} }], store = {}, hooks = {};
const failNext = {}; // name -> number of calls that should fail
const boom = k => { if (failNext[k] > 0) { failNext[k]--; throw new Error(k + ' failed'); } };
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { if (/^goal_/.test(k)) boom('persist'); store[k] = s; },
  updateTask: async (id, u) => { Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async o => { boom('addTask'); const id = 't' + tasks.length; tasks.push({ id, title: o.title, projectId: o.projectId, dueDay: o.dueDay, timeEstimate: o.timeEstimate, timeSpent: 0, isDone: false, tagIds: [], subTaskIds: [], created: tasks.length }); return id; },
  addProject: async o => { boom('addProject'); await new Promise(r => setTimeout(r, 20)); const id = 'p' + (projects.length + 1); projects.push({ id, title: o.title, theme: {} }); return id; },
  updateProject: async (id, u) => { Object.assign(projects.find(p => p.id === id), u); }, registerHook: (n, fn) => { hooks[n] = fn; return Promise.resolve(); }, Hooks: {},
};
const PLAN = o => Object.assign({ title: 'B2 Spanish', why: 'Live in Spain', deadline: day(100), category: 'Study', priority: 'high', measure: { type: 'hours', total: 150, unit: '', weekly: 6 },
  milestones: [{ title: 'B1 done', date: day(30) }, { title: 'Mock exam', date: day(60) }],
  tasks: [{ title: 'Unit 1', minutes: 45, day: day(1), milestone: 'B1 done' }, { title: 'Unit 2', minutes: 60, day: '', milestone: '' }, { title: 'Mock paper', minutes: 90, day: '', milestone: 'Mock exam' }] }, o || {});
const J = o => JSON.stringify(PLAN(o), null, 2);
(async () => {
  const dom = new JSDOM(html, { virtualConsole: new VirtualConsole(), runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), ev = (el, t) => el.dispatchEvent(new w.Event(t, { bubbles: true, cancelable: true }));
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (c || extra === undefined ? '' : '  got: ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); };
  await wait(300);
  const parse = t => w.__gcTest.parseAiPlan(t);
  const P = t => { try { return parse(t); } catch (e) { return { err: e.message }; } };
  let r;

  // ---- finding the plan in the answer ----
  r = P('Here is your plan:\n```json\n' + J() + '\n```\nGood luck!');
  ok('json fence with text around it', r.title === 'B2 Spanish' && r.tasks.length === 3 && r.milestones.length === 2 && r.priority === 1 && r.measure.total === 150, r);
  r = P('Use {curly brackets} like this.\n' + J() + '\nRemember: {stay} consistent :}');
  ok('brackets in the text before and after the plan', r.title === 'B2 Spanish' && r.tasks.length === 3, r);
  r = P('An opening { that never closes.\n```json\n' + J() + '\n```');
  ok('a stray opening bracket before the plan', r.title === 'B2 Spanish' && r.tasks.length === 3, r);
  r = P('Draft:\n```json\n' + J({ title: 'Draft plan' }) + '\n```\nYou asked for changes. Final:\n```json\n' + J({ title: 'Final plan' }) + '\n```');
  ok('two plans in one answer: the last one wins', r.title === 'Final plan', r);
  r = P(J({ title: 'Read {braces} and } more { here', why: 'a "quoted" word' }));
  ok('brackets and quotes inside a text', r.title === 'Read {braces} and } more { here' && r.why === 'a "quoted" word', r);
  r = P(JSON.stringify({ goal: PLAN() }));
  ok('plan wrapped in { "goal": … }', r.title === 'B2 Spanish' && r.tasks.length === 3, r);
  r = P(JSON.stringify({ final_plan: PLAN() }));
  ok('plan wrapped in another key', r.title === 'B2 Spanish' && r.tasks.length === 3, r);

  // ---- what chat apps do to JSON ----
  r = P(J({ why: 'I want to say “hola” and it’s ‘mine’' }));
  ok('curly quotes inside a text are kept as they are', r.why === 'I want to say “hola” and it’s ‘mine’', r);
  r = P(J({ why: 'It’s time' }).replace(/"/g, (m, i, s) => (/[\s{\[,:]/.test(s[i - 1]) ? '“' : '”')));
  ok('curly quotes used as the JSON quotes', r.title === 'B2 Spanish' && r.why === 'It’s time' && r.tasks.length === 3 && r.measure.type === 'hours', r);
  r = P('{ ‘title’: ‘Run 10k’, ‘deadline’: ‘' + day(50) + '’, ‘tasks’: [] }');
  ok('single curly quotes used as the JSON quotes', r.title === 'Run 10k' && r.deadline === day(50), r);
  r = P('{\n  "title": "Run 10k", // the name\n  /* when */ "deadline": "' + day(50) + '",\n  "milestones": [ { "title": "5k", "date": "' + day(20) + '", }, ],\n  "tasks": [ { "title": "Jog", "minutes": 30, }, ],\n}');
  ok('comments and trailing commas', r.title === 'Run 10k' && r.milestones.length === 1 && r.tasks.length === 1 && r.tasks[0].minutes === 30, r);
  r = P(J().replace(/\n  /g, '\n  '));
  ok('non-breaking spaces from copy and paste', r.title === 'B2 Spanish' && r.tasks.length === 3, r);
  r = P('{ "title": "Line\nbreak", "tasks": [] }');
  ok('line break inside a text', r.title === 'Line break', r);
  r = P(J({ title: 'Aprender español — 日本語 🎯' }));
  ok('unicode title', r.title === 'Aprender español — 日本語 🎯', r);

  // ---- broken answers give a clear message, never a wrong goal ----
  ok('no brackets at all', /could not find the plan/.test(P('nonsense').err), P('nonsense'));
  r = P(J().slice(0, J().indexOf('"Unit 2"')));
  ok('cut-off answer is refused, a milestone is not taken for the plan', /damaged or cut off/.test(r.err || ''), r);
  r = P(J().replace('"deadline"', 'deadline oops "x"'));
  ok('damaged answer is refused', /damaged or cut off/.test(r.err || ''), r);
  ok('no title', /no goal title/.test(P('{"deadline":"' + day(9) + '","tasks":[]}').err || ''), P('{"deadline":"' + day(9) + '","tasks":[]}'));
  ok('title of the wrong type', /no goal title/.test(P('{"title":{"a":1},"tasks":[]}').err || ''));
  ok('empty paste, null, a number', !!P('').err && !!P(null).err && !!P(42).err);
  r = P(w.__gcTest.aiPrompt());
  ok('pasting the prompt itself is refused', /example from the prompt/.test(r.err || ''), r);
  const ex = /```json\n([\s\S]*?)\n```/.exec(w.__gcTest.aiPrompt())[1].replace('short name of the goal', 'My goal').replace(/YYYY-MM-DD/g, day(40));
  r = P(ex);
  ok('the format the prompt asks for is the format that is read', r.title === 'My goal' && r.deadline === day(40) && r.category === 'Study' && r.priority === 1 && r.measure.type === 'hours' && r.measure.total === 150 && r.measure.weekly === 6 && r.milestones[0].date === day(40) && r.tasks[0].minutes === 45 && r.tasks[0].day === day(40) && r.tasks[0].ms === r.milestones[0].id, r);

  const t0 = Date.now(); P('{'.repeat(300000)); P('{"'.repeat(150000)); P('{"a":'.repeat(50000) + '1' + '}'.repeat(50000));
  ok('a huge nonsense paste is refused quickly instead of freezing the page', Date.now() - t0 < 5000, (Date.now() - t0) + ' ms');

  // ---- fields ----
  r = P(J({ measure: { type: 'Hours', total: '150', weekly: '6.5' }, priority: 3 }));
  ok('numbers as text, type in capitals, priority as a number', r.measure.type === 'hours' && r.measure.total === 150 && r.measure.weekly === 6.5 && r.priority === 3, r);
  r = P(J({ measure: { type: 'count', total: '1,200 applications', unit: 'applications', weekly: -4 } }));
  ok('"1,200 applications", negative weekly', r.measure.total === 1200 && r.measure.weekly === 0 && r.measure.unit === 'applications', r.measure);
  r = P(J({ measure: { type: 'hours', total: 1e30, weekly: 'lots' }, priority: 'urgent', category: 12 }));
  ok('absurd total is capped, unknown priority is medium', r.measure.total === 1000000 && r.measure.weekly === 0 && r.priority === 2 && r.category === '12', r);
  r = P(J({ measure: 'hours' }));
  ok('measure of the wrong type falls back to tasks', r.measure.type === 'tasks' && r.measure.total === 0, r.measure);
  const mins = v => P(J({ tasks: [{ title: 'T', minutes: v }] })).tasks[0].minutes;
  const mv = { '45': 45, '90 min': 90, '1h30': 90, '1h 30m': 90, '1.5h': 90, '2 hours': 120, '1:30': 90, '45m': 45, 'soon': 0 };
  ok('durations written as text', Object.keys(mv).every(k => mins(k) === mv[k]), Object.keys(mv).map(k => k + '=' + mins(k)));
  ok('negative, huge, fractional and missing minutes', mins(-30) === 0 && mins(100000) === 600 && mins(44.6) === 45 && mins(undefined) === 0 && mins(null) === 0 && mins({}) === 0, [mins(-30), mins(100000), mins(44.6), mins(undefined)]);
  r = P(J({ deadline: '2027-02-31' }));
  ok('a date that does not exist is not a deadline', r.deadline === '', r.deadline);
  r = P(J({ deadline: 'next summer', milestones: [{ title: 'A', date: '2027-13-01' }, { title: 'B', date: 5 }, { title: 'C' }] }));
  ok('unreadable dates are dropped and reported', r.deadline === '' && r.milestones.every(x => x.date === '') && /3 milestones have no date/.test(r.notes.join(' ')), r);
  const iso = day(40), p = iso.split('-');
  r = P(J({ deadline: iso + 'T00:00:00Z', milestones: [{ title: 'A', date: p[0] + '/' + (+p[1]) + '/' + (+p[2]) }] }));
  ok('date with a time, date without leading zeros', r.deadline === iso && r.milestones[0].date === iso, r);
  r = P(J({ deadline: day(-5) }));
  ok('deadline in the past is reported', r.deadline === day(-5) && /deadline is already in the past/.test(r.notes.join(' ')), r.notes);
  r = P(J({ deadline: day(20), milestones: [{ title: 'Late', date: day(30) }, { title: 'Gone', date: day(-3) }, { title: 'Fine', date: day(10) }], tasks: [{ title: 'a', day: day(25) }, { title: 'b', day: day(-2) }, { title: 'c', day: 'tomorrow' }, { title: 'd', day: day(2) }] }));
  ok('milestones and tasks around the deadline are reported', /1 milestone is dated after the deadline/.test(r.notes.join(' ')) && /1 milestone is dated in the past/.test(r.notes.join(' ')) && /1 task is planned after the deadline/.test(r.notes.join(' ')) && /2 tasks have a day that is in the past or not a date/.test(r.notes.join(' ')), r.notes);
  ok('past or unreadable task days go to the backlog', r.tasks.map(t => t.day).join('|') === day(25) + '|||' + day(2), r.tasks);
  r = P(J({ milestones: [{ title: 'Same', date: day(10) }, { title: 'same', date: day(20) }], tasks: [{ title: 'Dup', milestone: ' SAME ' }, { title: 'Dup', milestone: 'nothing like it' }, { title: 'Dup', milestone: 7 }] }));
  ok('duplicate names: task goes to the first matching milestone, unknown ones to none', r.milestones.length === 2 && r.tasks.length === 3 && r.tasks[0].ms === r.milestones[0].id && r.tasks[1].ms === '' && r.tasks[2].ms === '', r);
  r = P(J({ milestones: 'none', tasks: null }));
  ok('lists of the wrong type', r.milestones.length === 0 && r.tasks.length === 0 && /no tasks/.test(r.notes.join(' ')), r);
  r = P(J({ milestones: ['First', 'Second'], tasks: ['Do this', '', null, 5, { minutes: 5 }, { title: '   ' }, { title: 'Real' }] }));
  ok('plain texts as list items, empty items skipped', r.milestones.length === 2 && r.tasks.map(t => t.title).join('|') === 'Do this|Real', r);
  const many = []; for (let i = 0; i < 250; i++) many.push({ title: 'Task ' + i, minutes: 30 });
  r = P(J({ title: 'T'.repeat(5000), why: 'w'.repeat(5000), category: 'c'.repeat(100), tasks: many, milestones: many.slice(0, 30) }));
  ok('very long texts and lists are cut', r.title.length === 120 && r.why.length === 500 && r.category.length === 30 && r.tasks.length === 200 && r.milestones.length === 20 && /first 200 tasks/.test(r.notes.join(' ')), [r.title.length, r.why.length, r.tasks.length, r.milestones.length]);
  ok('a real calendar date is needed everywhere', !w.__gcTest.validDay('2027-02-31') && !w.__gcTest.validDay('2027-13-01') && !w.__gcTest.validDay('2027-00-10') && w.__gcTest.validDay('2028-02-29') && !w.__gcTest.validDay('2027-02-29'));

  // ---- the dialog ----
  const open = async () => { q('[data-tab=goals]').click(); await wait(30); q('[data-act=ai-goal]').click(); await wait(50); };
  const paste = async t => { const i = q('#ai-in'); i.value = t; ev(i, 'input'); await wait(10); };
  const btn = () => q('.modal [data-check]');
  const goalProjects = () => projects.filter(p => p.id !== 'INBOX_PROJECT' && p.id !== 'p1');
  await open();
  await paste('Sure! ' + J({ title: X, why: X, category: X, measure: { type: 'count', total: 30, unit: X, weekly: 5 }, milestones: [{ title: X, date: day(10) }], tasks: [{ title: X, minutes: 30, day: day(1), milestone: X }] }));
  btn().click(); await wait(30);
  ok('preview shows the plan and the button changes', /Plan understood/.test(q('#ai-prev').textContent) && btn().textContent === 'Create this goal', btn().textContent);
  ok('preview: HTML in the plan stays text', doc.querySelectorAll('.xss').length === 0 && q('#ai-prev').textContent.includes('<img class=xss'));
  await paste('changed'); ok('editing the text goes back to "Check the plan"', btn().textContent === 'Check the plan' && q('#ai-prev').innerHTML === '');
  btn().click(); await wait(20); ok('a bad paste shows the reason and creates nothing', /could not find the plan/.test(q('.modal').textContent) && btn().textContent === 'Check the plan' && goalProjects().length === 0);
  await paste(J({ title: X, why: X, category: X, measure: { type: 'count', total: 30, unit: X, weekly: 5 }, milestones: [{ title: X, date: day(10) }], tasks: [{ title: X, minutes: 30, day: day(1), milestone: X }] }));
  btn().click(); await wait(20);
  btn().click(); btn().click(); btn().click();
  ok('while creating, the button is locked', btn().disabled === true && /Creating/.test(btn().textContent), btn().textContent);
  await wait(400);
  ok('double click creates one goal, not two', goalProjects().length === 1 && tasks.length === 1, [goalProjects().length, tasks.length]);
  ok('dialog closed, goal page open', !q('.modal') && !!q('#g-summary') && /Goal created with 1 milestone and 1 task/.test(q('.toast').textContent), q('.toast') && q('.toast').textContent);
  ok('goal page: HTML in the plan stays text', doc.querySelectorAll('.xss').length === 0);
  for (const tab of ['today', 'calendar', 'review', 'year', 'goals']) { q('[data-tab=' + tab + ']').click(); await wait(40); }
  ok('other pages: HTML in the plan stays text', doc.querySelectorAll('.xss').length === 0);
  let g = JSON.parse(store['goal_' + goalProjects()[0].id]);
  ok('goal saved with the milestone link', g.measure.unit === X.slice(0, 30) && g.milestones.length === 1 && g.taskMs[tasks[0].id] === g.milestones[0].id, g);

  // the unit of a count goal also appears in "Get back on course"
  g.log = {}; for (let i = 1; i <= 10; i++) g.log[day(-i)] = 1; g.startDay = day(-20); g.deadline = day(5); g.measure.total = 300; store['goal_' + goalProjects()[0].id] = JSON.stringify(g);
  hooks.persistedDataChanged(); await wait(700);
  q('[data-tab=goals]').click(); await wait(30); q('.goal-card[data-id=' + goalProjects()[0].id + ']').click(); await wait(40);
  const rcb = q('[data-act=recover]'); if (rcb) { rcb.click(); await wait(40); }
  ok('"Get back on course": HTML in the unit stays text', !!q('.modal .rc') && doc.querySelectorAll('.xss').length === 0, !!q('.modal .rc'));
  doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(20);

  // ---- when the app fails half-way ----
  const count = () => ({ p: goalProjects().length, t: tasks.length });
  let before = count();
  failNext.addProject = 1; await open(); await paste(J({ title: 'Retry A' })); btn().click(); await wait(20); btn().click(); await wait(200);
  ok('project could not be created: dialog stays open with the reason, nothing was made', !!q('.modal') && /Could not create the goal: addProject failed/.test(q('#ai-err').textContent) && btn().textContent === 'Create this goal' && !btn().disabled && count().p === before.p, q('#ai-err') && q('#ai-err').textContent);
  ok('the pasted plan is still there', /Retry A/.test(q('#ai-in').value));
  btn().click(); await wait(400);
  ok('second try works and makes exactly one goal', !q('.modal') && count().p === before.p + 1 && count().t === before.t + 3, count());

  before = count();
  failNext.persist = 1; await open(); await paste(J({ title: 'Retry B' })); btn().click(); await wait(20); btn().click(); await wait(300);
  ok('plan could not be saved: says so and offers to try again', !!q('.modal') && /goal was created, but not all of it/.test(q('#ai-err').textContent) && btn().textContent === 'Try again', q('#ai-err') && q('#ai-err').textContent);
  btn().click(); await wait(400);
  const pb = projects.filter(x => x.title === 'Retry B');
  ok('trying again does not create a second project', pb.length === 1 && count().p === before.p + 1 && count().t === before.t + 3 && !!store['goal_' + pb[0].id] && JSON.parse(store['goal_' + pb[0].id]).milestones.length === 2, count());

  before = count();
  failNext.addTask = 2; await open(); await paste(J({ title: 'Retry C' })); btn().click(); await wait(20); btn().click(); await wait(300);
  ok('some tasks failed: the number is reported, not hidden', !!q('.modal') && /2 of 3 tasks could not be added/.test(q('#ai-err').textContent) && count().t === before.t + 1, q('#ai-err') && q('#ai-err').textContent);
  btn().click(); await wait(400);
  const pc = projects.filter(x => x.title === 'Retry C');
  ok('trying again adds only the missing tasks', !q('.modal') && pc.length === 1 && count().t === before.t + 3 && tasks.filter(t => t.projectId === pc[0].id).map(t => t.title).sort().join('|') === 'Mock paper|Unit 1|Unit 2', tasks.filter(t => t.projectId === (pc[0] || {}).id).map(t => t.title));
  g = JSON.parse(store['goal_' + pc[0].id]);
  ok('milestone links survive the retry', Object.keys(g.taskMs).length === 2, g.taskMs);

  // ---- undo after the data was refreshed in between ----
  q('[data-tab=today]').click(); await wait(40);
  const msb = q('[data-act=ms-done]'), mpid = msb.dataset.pid, mid = msb.dataset.id; msb.click(); await wait(60);
  const msOf = () => JSON.parse(store['goal_' + mpid]).milestones.find(x => x.id === mid);
  hooks.persistedDataChanged(); await wait(700);
  const ub = q('.toast button'); if (ub) ub.click(); await wait(80);
  ok('Undo of "Reached" still works after a refresh', !!ub && !msOf().done, msOf());
  // ---- one failed background refresh must not block saving for the rest of the session ----
  const keepLoad = api.loadSyncedData; let loads = 0;
  api.loadSyncedData = async () => { loads++; throw new Error('bridge timeout'); }; hooks.persistedDataChanged(); await wait(700); api.loadSyncedData = keepLoad;
  q('[data-tab=today]').click(); await wait(40);
  const ms2 = q('[data-act=ms-done]'), pid2 = ms2.dataset.pid, id2 = ms2.dataset.id; ms2.click(); await wait(80);
  ok('saving still works after a failed refresh', loads > 0 && !!JSON.parse(store['goal_' + pid2]).milestones.find(x => x.id === id2).done, q('.toast') && q('.toast').textContent);
  loads = 0; api.loadSyncedData = async k => { loads++; return keepLoad(k); }; hooks.anyTaskUpdate(); await wait(700); api.loadSyncedData = keepLoad;
  ok('the missed data refresh is done at the next chance', loads > 0, loads);

  // ---- a tick that the app refuses must not be reported as done ----
  const tb = q('[data-act=task-done]'), keep = api.updateTask;
  api.updateTask = async () => { throw new Error('offline'); }; tb.click(); await wait(60); api.updateTask = keep;
  ok('a failed tick says so instead of "Done"', /Could not update the task/.test(q('.toast').textContent) && !/^Done/.test(q('.toast').textContent), q('.toast').textContent);
  ok('no script errors', errs.length === 0, errs);
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST FAIL', e); process.exit(1); });
