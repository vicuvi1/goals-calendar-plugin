// Round 11 G (goals): G1 the tidy "More" menu, G2 new goal from a past goal or a built-in template with a preview,
// G3 the finish card (result, feeling, final numbers; History; next stage), G4 ongoing goals and habits (weekly
// status, ticks, 8 weeks), G5 the monthly health check, G6 the Notes page of a goal (tabs, search, short links).
// Today is fixed to Thursday 2026-12-03 (weeks start on Monday, so 4 days of the week are gone, and it is a "first
// days of the month" day). Old goal data without the new fields still loads.
// usage: node r11g-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const TODAY = '2026-12-03';
const day = n => { const x = new Date(2026, 11, 3); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const at = n => new Date(day(n) + 'T12:00').getTime();
const H = 3600000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'es', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [
  T('e1', 'Grammar unit 4', { dueDay: day(1), timeEstimate: 45 * 60000, timeSpentOnDay: { [day(-20)]: 2 * H, [day(-2)]: 1 * H }, timeSpent: 3 * H }),
  T('e2', 'Mock exam', {}),
  // a finished goal: its tasks are the structure to copy
  T('o1', 'List all topics', { projectId: 'old', isDone: true, doneOn: at(-200), timeEstimate: 30 * 60000, created: 1 }),
  T('o2', 'Past paper 1', { projectId: 'old', isDone: true, doneOn: at(-190), timeEstimate: 120 * 60000, created: 2, subTaskIds: ['o2a'] }),
  T('o2a', 'Part A', { projectId: 'old', parentId: 'o2', isDone: true, doneOn: at(-190), timeEstimate: 60 * 60000, created: 3 }),
  T('o3', 'Formula sheet', { projectId: 'old', dueDay: day(-210), created: 4 }),
  // ongoing goals
  T('h1', 'Hours practice', { projectId: 'piano', timeSpentOnDay: { [day(-3)]: 2 * H, [day(-1)]: 1 * H, [day(-10)]: 4 * H, [day(-17)]: 5 * H }, timeSpent: 12 * H }),
  T('s1', 'Swim', { projectId: 'swim', isDone: true, doneOn: at(-2) }), T('s2', 'Swim', { projectId: 'swim', isDone: true, doneOn: at(-9) }), T('s3', 'Swim', { projectId: 'swim', isDone: true, doneOn: at(-11) }),
  T('j1', 'Update CV', { projectId: 'job', dueDay: day(0) }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'es', title: 'Spanish B1', theme: { primary: '#e91e63' } }, { id: 'old', title: 'ALGA exam', theme: { primary: '#3f51b5' } },
  { id: 'run', title: 'Run 3 times a week', theme: { primary: '#4caf50' } }, { id: 'piano', title: 'Piano practice', theme: {} }, { id: 'swim', title: 'Swim twice a week', theme: {} },
  { id: 'job', title: 'Second job', theme: {} }, { id: 'park', title: 'Guitar', theme: {} }, { id: 'legacy', title: 'Legacy goal', theme: {} }];
const store = {
  settings: JSON.stringify({ dayLimits: [600, 600, 600, 600, 600, 600, 600], weekStart: 1, lastReviewDay: day(-1) }),
  goal_es: JSON.stringify({ startDay: day(-40), deadline: day(60), priority: 1, measure: { type: 'hours', total: 40, weekly: 4 },
    milestones: [{ id: 'a', title: 'Present tense', date: day(-10), done: day(-11), note: 'Use the green book' }, { id: 'b', title: 'Past tenses', date: day(30), comments: [{ id: 'sc1', at: at(-3), text: 'Ask the tutor about pretérito' }] }],
    taskMs: {}, notes: 'Exam room 204\n\nBring ID and two pens', links: [{ id: 'l1', title: '', url: 'https://www.example.com/courses/spanish-b1/unit-4?x=1' }, { id: 'l2', title: 'Drive folder', url: 'https://drive.google.com/drive/folders/abc' }],
    comments: [{ id: 'c1', at: at(-5), text: 'Integrals still hard, see https://youtube.com/watch?v=xyz for help', mood: 2 }, { id: 'c2', at: at(-1), text: 'Café session went well' }],
    results: [{ id: 'r1', date: day(-7), value: 72, max: 100, label: 'mock reading' }], details: [{ id: 'd1', label: 'Teacher', type: 'text', value: 'Ms Pérez' }],
    mistakes: [{ id: 'k1', what: 'ser vs estar', fix: 'estar for states', added: day(-4), due: day(1), step: 0, ok: false }], tlNotes: [{ id: 'n1', date: day(-15), text: 'Holiday week' }] }),
  goal_old: JSON.stringify({ startDay: day(-220), deadline: day(-180), completed: true, completedOn: day(-182), measure: { type: 'hours', total: 30, weekly: 5 }, category: 'Study', priority: 1,
    milestones: [{ id: 'm1', title: 'Topics learned', date: day(-200), done: day(-201) }, { id: 'm2', title: 'Mock exams', date: day(-185) }], taskMs: { o2: 'm2' }, details: [{ id: 'x', label: 'Room', type: 'text', value: '101' }] }),
  goal_run: JSON.stringify({ startDay: day(-30), ongoing: true, measure: { type: 'count', total: 0, unit: 'runs', weekly: 3 }, log: { [day(-3)]: 1, [day(-8)]: 1, [day(-9)]: 1, [day(-12)]: 1 }, milestones: [] }),
  goal_piano: JSON.stringify({ startDay: day(-60), ongoing: true, measure: { type: 'hours', total: 0, weekly: 5 }, milestones: [] }),
  goal_swim: JSON.stringify({ startDay: day(-60), ongoing: true, measure: { type: 'tasks', total: 0, weekly: 0 }, weekTimes: { n: 2, title: 'Swim', minutes: 45 }, milestones: [] }),
  goal_job: JSON.stringify({ startDay: day(-1), deadline: day(50), measure: { type: 'count', total: 20, unit: 'applications' }, milestones: [] }),
  goal_park: JSON.stringify({ startDay: day(-90), deadline: day(90), paused: true, measure: { type: 'hours', total: 30 }, milestones: [] }),
  goal_legacy: JSON.stringify({ deadline: day(90), milestones: [], measure: { type: 'tasks' }, lookBack: { worked: 'x', hours: 3, tasksDone: 1, days: 9 } }), // old data
};
let n = 0; const added = { projects: [], tasks: [] };
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: TODAY, startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  addProject: async p => { const id = 'np' + (++n); projects.push({ id, title: p.title, theme: {} }); added.projects.push(Object.assign({ id }, p)); return id; },
  updateProject: async (id, u) => { Object.assign(projects.find(p => p.id === id), u); },
  addTask: async t => { const id = 'nt' + (++n); tasks.push(T(id, t.title, { projectId: t.projectId, timeEstimate: t.timeEstimate, dueDay: t.dueDay, parentId: t.parentId })); added.tasks.push(Object.assign({ id }, t)); return id; },
  updateTask: async (id, u) => { Object.assign(tasks.find(t => t.id === id) || {}, u); }, deleteTask: async () => {},
  startTracking: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const logs = [];
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; w.navigator.clipboard = { writeText: async () => {} };
    ['log', 'warn', 'error', 'info'].forEach(k => { const o = w.console[k]; w.console[k] = (...a) => { logs.push(a.map(String).join(' ')); }; }); } });
  await wait(500);
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
  const G = k => JSON.parse(store[k]), R = w.__gcTest.r11g;
  const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const goList = async () => { q('[data-tab=goals]').click(); await wait(80); if (q('[data-act=back]')) { q('[data-act=back]').click(); await wait(80); } };
  const card = pid => q('.goal-card[data-id="' + pid + '"]');
  const openGoal = async pid => { await goList(); card(pid).click(); await wait(150); };
  const close = async () => { const b = q('.modal [data-x]'); if (b) b.click(); await wait(30); };

  // ---------- G1: the More menu ----------
  await goList();
  card('es').querySelector('[data-act=goal-menu]').click(); await wait(60);
  ok('G1 the More menu is a one-column list, not the old grid', !!q('.modal .r11g-menu') && !q('.modal .gm-grid'));
  const keys = qa('.modal .r11g-mi').map(b => b.dataset.k);
  ok('G1 the three most used on top: Open, Ask AI, Add a task for today, Add time', qa('.modal .r11g-top .r11g-mi').map(b => b.dataset.k).join() === 'open,askai,task,log' && keys.slice(0, 4).join() === 'open,askai,task,log', keys.join());
  ok('G1 four labelled groups: Plan · Time · Goal · Export', qa('.modal .r11g-gl').map(txt).join(' · ') === 'Plan · Time · Goal · Export', qa('.modal .r11g-gl').map(txt).join());
  const old = ['done', 'open', 'task', 'log', 'plan', 'next', 'focus', 'mvl', 'mvr', 'park', 'arch', 'copy', 'tpl', 'whatif', 'print', 'r6shift', 'r6doc'];
  ok('G1 the same actions, nothing removed (17 old ones)', old.every(k => keys.indexOf(k) >= 0), old.filter(k => keys.indexOf(k) < 0).join());
  ok('G1 every item: an icon and a label', qa('.modal .r11g-mi').every(b => b.querySelector('svg.ic') && txt(b).length > 3));
  ok('G1 Plan has Plan / Schedule / Focus / Continue; Export has template / Print / document', ['plan', 'next', 'focus', 'cont'].every(k => q('.r11g-grp[aria-label=Plan] [data-k=' + k + ']')) && ['tpl', 'print', 'r6doc'].every(k => q('.r11g-grp[aria-label=Export] [data-k=' + k + ']')));
  const ed = q('.modal .r11g-ed');
  ok('G1 the quick edit fields are folded under "Edit details" (closed)', !!ed && !ed.open && /Edit details/.test(txt(ed.querySelector('summary'))) && !!ed.querySelector('#gm-form #gm-dl') && !!ed.querySelector('#gm-ms'));
  qa('.modal .r11g-mi')[0].focus(); fire(q('.modal .r11g-menu'), 'keydown'); // no key: nothing happens
  q('.modal .r11g-menu').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  ok('G1 arrow keys move in the list', doc.activeElement === qa('.modal .r11g-mi')[1]);
  q('#gm-dl').value = day(70); q('#gm-week').value = '6'; fire(q('#gm-form'), 'submit'); await wait(120);
  ok('G1 Edit details still saves (deadline, per week)', G('goal_es').deadline === day(70) && G('goal_es').measure.weekly === 6);
  card('es').querySelector('[data-act=goal-menu]').click(); await wait(60);
  q('.modal [data-k=open]').click(); await wait(120);
  ok('G1 "Open the full goal page" opens it', !!q('#g-summary') && w.__gcTest && /Spanish B1/.test(txt(q('.gh-main h2'))));
  q('.gp-top [data-act=goal-menu]').click(); await wait(60);
  ok('G1 the goal page "More" opens the same menu (no list moves there)', !!q('.modal .r11g-menu') && !q('.modal [data-k=mvl]') && !!q('.modal [data-k=notes]'));
  await close();
  await goList(); card('run').querySelector('[data-act=goal-menu]').click(); await wait(60);
  ok('G1 an ongoing goal: header says this week, no deadline field, no "Try another deadline"', /this week/.test(txt(q('.r11g-mh'))) && !q('#gm-dl') && !q('.modal [data-k=whatif]'));
  await close();

  // ---------- G2: new goal from a template or a past goal ----------
  await goList(); q('[data-act=new-goal]').click(); await wait(60);
  ok('G2 New goal offers: Blank, One of my goals, A ready template, My saved templates', !!q('.r11g-start') && /Blank/.test(txt(q('.r11g-start'))) && !!q('[data-r11gs=goal]') && !!q('[data-r11gs=tpl]') && !!q('.modal [data-mytpl]') && !!q('#ng-title'));
  q('[data-r11gs=tpl]').click(); await wait(60);
  ok('G2 five built-in templates: Exam, Language level, Job search, Habit 3× a week, Read a book', qa('.modal [data-b11]').map(b => txt(b.querySelector('b'))).join('|') === 'Exam|Language level|Job search|Habit 3× a week|Read a book');
  q('[data-b11=exam]').click(); await wait(60);
  ok('G2 preview before creating: name, start, deadline = start + 42 days', q('#r11g-pn').value === 'Exam' && q('#r11g-ps').value === TODAY && q('#r11g-pd').value === day(42));
  ok('G2 preview lists 3 sub-goals with dates from the start and 5 tasks without dates', qa('#r11g-pb .r11g-pv')[0].children.length === 3 && /day 21/.test(txt(q('#r11g-pb'))) && qa('#r11g-pb .r11g-pv')[1].children.length === 5 && /no dates/.test(txt(q('#r11g-pb'))));
  q('#r11g-ps').value = day(7); fire(q('#r11g-ps'), 'change'); await wait(20);
  ok('G2 a new start moves the deadline and the sub-goal dates', q('#r11g-pd').value === day(49) && txt(qa('#r11g-pb .r11g-pv li')[0]).indexOf('day 21') >= 0);
  q('#r11g-pn').value = 'Analysis exam'; const tn0 = added.tasks.length;
  fire(q('#r11g-pf'), 'submit'); await wait(500);
  const npid = added.projects[added.projects.length - 1].id, ng = G('goal_' + npid);
  ok('G2 created: the goal, its measure, 3 sub-goals at start + 21/33/40', added.projects[added.projects.length - 1].title === 'Analysis exam' && ng.measure.type === 'hours' && ng.measure.total === 40 && ng.milestones.map(m => m.date).join() === [day(28), day(40), day(47)].join() && ng.deadline === day(49) && ng.startDay === day(7), JSON.stringify(ng.milestones));
  const nts = added.tasks.slice(tn0);
  ok('G2 5 tasks, none with a date, linked to their sub-goals', nts.length === 5 && nts.every(t => !t.dueDay) && Object.keys(ng.taskMs).length === 5, JSON.stringify(nts.map(t => t.dueDay)));
  // habit template: ongoing, no deadline field, weekly 3
  R.preview(R.builtin('habit')); await wait(40);
  ok('G2 the habit template is ongoing: no deadline field', !q('#r11g-pd') && /Ongoing/.test(txt(q('#r11g-pb'))));
  fire(q('#r11g-pf'), 'submit'); await wait(500);
  const hp = added.projects[added.projects.length - 1].id, hg = G('goal_' + hp);
  ok('G2 habit created: ongoing, counts sessions, 3 a week', hg.ongoing === true && !hg.deadline && hg.measure.type === 'count' && hg.measure.unit === 'sessions' && hg.measure.weekly === 3);
  // from a past goal
  await goList(); q('[data-act=new-goal]').click(); await wait(60); q('[data-r11gs=goal]').click(); await wait(60);
  ok('G2 the past-goal list shows finished goals too', !!q('.modal [data-g=old]') && /finished/.test(txt(q('.modal [data-g=old]'))));
  const tp = R.tplFromGoal('old');
  ok('G2 copied structure: measure, sub-goals relative to the old start (20 and 35 days), tasks incl. done ones, no dates', tp.measure.type === 'hours' && tp.measure.total === 30 && tp.measure.weekly === 5 && tp.milestones.map(m => m.off).join() === '20,35' &&
    tp.tasks.map(t => t.title).join('|') === 'List all topics|Past paper 1|Formula sheet' && tp.tasks[1].subs.length === 1 && tp.tasks[1].ms === 1 && tp.days === 40, JSON.stringify(tp));
  q('.modal [data-g=old]').click(); await wait(60);
  ok('G2 its preview: "Copy of ALGA exam", deadline start + 40', q('#r11g-pn').value === 'Copy of ALGA exam' && q('#r11g-pd').value === day(40) && /2 sub-goals/.test(txt(q('#r11g-pb'))) && /3 tasks/.test(txt(q('#r11g-pb'))));
  const tn1 = added.tasks.length; fire(q('#r11g-pf'), 'submit'); await wait(500);
  const cp = added.projects[added.projects.length - 1].id, cg = G('goal_' + cp), cts = added.tasks.slice(tn1);
  ok('G2 the copy: sub-goals at today + 20/35, open again, no time or comments', cg.milestones.map(m => m.date).join() === [day(20), day(35)].join() && cg.milestones.every(m => !m.done) && !cg.completed && cg.details.length === 1 && cg.details[0].value === '');
  ok('G2 the copy: tasks without dates, the step kept as a sub-task', cts.filter(t => !t.parentId).length === 3 && cts.every(t => !t.dueDay) && cts.some(t => t.parentId && t.title === 'Part A'), JSON.stringify(cts));

  // ---------- G4: ongoing goals and habits ----------
  ok('G4 a count habit (3 runs a week, 1 run this week, Thursday): Behind', R.week('run').val === 1 && R.week('run').target === 3 && R.st('run') === 'behind', JSON.stringify(R.week('run')));
  ok('G4 the number behind it: "This week: 1 of 3 runs. 2 by yesterday would have been on pace."', /This week: 1 of 3 runs\. 2 by yesterday would have been on pace\./.test(R.num('run')), R.num('run'));
  ok('G4 hours goal 3 of 5 h by Thursday: On track', Math.abs(R.week('piano').val - 3) < 1e-9 && R.st('piano') === 'ok' && /On pace/.test(R.num('piano')), R.num('piano'));
  ok('G4 "2 times a week" (sessions): 1 of 2 times → On track, counted in times', R.week('swim').unit === 'times' && R.week('swim').val === 1 && R.week('swim').target === 2 && R.st('swim') === 'ok' && /This week: 1 of 2 times\. On pace/.test(R.num('swim')), R.num('swim'));
  ok('G4 habits: the count habit and the session habit; the hours goal is not one', R.habit('run') && R.habit('swim') && !R.habit('piano'));
  await goList();
  ok('G4 card: this week against the target, the 7 days as small boxes (Mon ticked)', /This week 1 \/ 3 runs/.test(txt(card('run'))) && card('run').querySelectorAll('.r11g-tks.sm .r11g-tk').length === 7 && card('run').querySelectorAll('.r11g-tk.on').length === 1 && !/deadline/i.test(txt(card('run').querySelector('.r9-prog'))), txt(card('run')));
  ok('G4 card of the session habit says "1 / 2 times"', /This week 1 \/ 2 times/.test(txt(card('swim'))));
  await openGoal('run');
  ok('G4 goal page: weekly view with a bar, 7 day boxes (4 can be ticked), the last 8 weeks', !!q('.r11g-wk') && qa('.r11g-wk button.r11g-tk').length === 4 && qa('.r11g-wk .r11g-tk.fut').length === 3 && qa('.r11g-hist .hb').length === 8 && /reached in 0 of the 7 full weeks/.test(txt(q('.r11g-hist'))), txt(q('#g-summary2')));
  ok('G4 no deadline wording on the page, only the weekly target', /No end date and no forecast/.test(txt(q('#g-summary2'))) && !/days left|Needed per week/.test(txt(q('#g-summary'))));
  q('.r11g-wk button.r11g-tk[data-d="' + day(-2) + '"]').click(); await wait(150);
  ok('G4 ticking Tuesday counts it: 2 runs, now On track', G('goal_run').log[day(-2)] === 1 && R.st('run') === 'ok' && qa('.r11g-wk .r11g-tk.on').length === 2);
  q('.r11g-wk button.r11g-tk[data-d="' + day(-2) + '"]').click(); await wait(150);
  ok('G4 ticking it again takes it away', !(day(-2) in G('goal_run').log) && R.st('run') === 'behind');
  await R.tick('run', day(2)); await wait(60);
  ok('G4 a future day cannot be ticked', !(day(2) in G('goal_run').log));
  await openGoal('piano');
  ok('G4 the 8 weeks of an hours goal: this week 3 h, the week before 4 h', /The last 8 weeks: .*4, 3 h/.test(q('.r11g-hist').getAttribute('aria-label')), q('.r11g-hist').getAttribute('aria-label'));

  // ---------- G3: finish a goal properly ----------
  await openGoal('es');
  q('#g-summary [data-act=goal-done]').click(); await wait(150);
  ok('G3 "Goal completed" opens the finish card', !!q('.r11g-fin') && !!q('#lb-form') && !!q('#r11g-res') && qa('.r11g-fin [data-feel]').length === 5);
  const tiles = qa('.r11g-fn .gh-tile').map(txt);
  ok('G3 final numbers auto-filled: hours, tasks, days, stages', tiles.length === 4 && /3h/.test(tiles[0]) && /0\s*tasks done/.test(tiles[1]) && /41\s*days/.test(tiles[2]) && /1\s*stage/.test(tiles[3]), tiles.join(' | '));
  ok('G3 the look back questions are folded and optional', !q('.r11g-lq').open && !q('#lb-w').required && /What worked\?/.test(txt(q('.modal'))));
  ok('G3 two ways on: Done, Start the next stage', /Done/.test(txt(q('#lb-form [type=submit]'))) && !!q('[data-next]'));
  q('#r11g-res').value = 'Passed the B1 test with 8.5'; q('.r11g-fin [data-feel="4"]').click(); q('.r11g-fin [data-feel="4"]').click(); q('.r11g-fin [data-feel="5"]').click();
  ok('G3 one feeling at a time, a second click clears it', q('[data-feel="5"]').classList.contains('on') && !q('[data-feel="4"]').classList.contains('on'));
  fire(q('#lb-form'), 'submit'); await wait(150);
  const lb = G('goal_es').lookBack;
  ok('G3 saved with the goal: result, feeling, stages, numbers', G('goal_es').completed && lb.result === 'Passed the B1 test with 8.5' && lb.feel === 5 && lb.stages === 1 && lb.hours === 3 && lb.days === 41, JSON.stringify(lb));
  ok('G3 the goal page look back shows the result and the face', /Passed the B1 test with 8.5/.test(txt(q('.lb-card'))) && !!q('.lb-card .r11g-res .cm-face.m5'));
  await goList(); q('[data-act=go-tab][data-t=history]').click(); await wait(120);
  const he = qa('.hs-e').find(e => /Spanish B1/.test(txt(e)));
  ok('G3 History shows the result line and the feeling', !!he && /Result: Passed the B1 test with 8.5/.test(txt(he)) && !!he.querySelector('.cm-face.m5'), he ? txt(he) : 'none');
  await openGoal('es'); q('.lb-card [data-act=lb-edit]').click(); await wait(60);
  ok('G3 it can be edited later (same card, values kept, questions open)', !!q('.r11g-fin') && q('#r11g-res').value === 'Passed the B1 test with 8.5' && q('[data-feel="5"]').classList.contains('on') && q('.r11g-lq').open && !q('[data-next]'));
  await close();
  // next stage from the finish card (round 10)
  await openGoal('job'); q('#g-summary [data-act=goal-done]').click(); await wait(150);
  q('[data-next]').click(); await wait(150);
  ok('G3 "Start the next stage" opens the round 10 stage dialog', !!q('#r10-nt') && /Second job — stage 2/.test(q('#r10-nt').value));
  ok('G3 ... and the numbers were kept (stages 1)', G('goal_job').completed && G('goal_job').lookBack.stages === 1);
  await close();
  ok('G3 old look backs (no result, feeling, stages) still load', (() => { const g = w.__gcTest.r10.norm(G('goal_legacy')); return g.lookBack && g.lookBack.hours === 3 && !('result' in g.lookBack) && !('feel' in g.lookBack) && !('stages' in g.lookBack); })());

  // ---------- G5: the monthly health check ----------
  await goList();
  ok('G5 Dec 3: one quiet row per active goal started before December (not the new, parked or finished ones)', !!q('.r11g-hc') && qa('.r11g-hc-r').length === R.hcRows().length && R.hcRows().indexOf('job') < 0 && R.hcRows().indexOf('park') < 0 && R.hcRows().indexOf('es') < 0 && R.hcRows().indexOf('run') >= 0 && R.hcRows().indexOf('legacy') >= 0, R.hcRows().join());
  const hrow = pid => qa('.r11g-hc-r').find(r => r.querySelector('[data-id="' + pid + '"]'));
  ok('G5 each row: keep · adjust · pause · finish', ['keep', 'adjust', 'pause', 'finish'].every(k => !!hrow('run').querySelector('[data-k=' + k + ']')));
  hrow('run').querySelector('[data-k=keep]').click(); await wait(120);
  const hc = JSON.parse(store.settings).healthCheck;
  ok('G5 Keep: handled for the month, the row goes away', hc && hc.month === '2026-12' && hc.done.run === 'keep' && !hrow('run'), JSON.stringify(hc));
  hrow('legacy').querySelector('[data-k=adjust]').click(); await wait(120);
  ok('G5 Adjust on a dated goal opens Extend (round 10)', !!q('#r10-dl') && JSON.parse(store.settings).healthCheck.done.legacy === 'adjust');
  await close(); await goList();
  hrow('piano').querySelector('[data-k=adjust]').click(); await wait(120);
  ok('G5 Adjust on an ongoing goal opens the menu with Edit details open', !!q('.modal .r11g-ed[open]') && !!q('#gm-week'));
  await close(); await goList();
  hrow('swim').querySelector('[data-k=pause]').click(); await wait(150);
  ok('G5 Pause parks the goal', G('goal_swim').paused === true && !hrow('swim'));
  const left = R.hcRows();
  ok('G5 the handled goals stay away', left.indexOf('run') < 0 && left.indexOf('swim') < 0 && left.indexOf('legacy') < 0 && left.indexOf('piano') < 0, left.join());
  R.setHc({ month: '2026-11', done: { run: 'keep' }, all: true });
  ok('G5 last month\'s answers do not count this month', R.hcRows().indexOf('run') >= 0);
  await goList(); q('[data-tab=today]').click(); await wait(40); await goList();
  q('.r11g-hc [data-k=all]').click(); await wait(120);
  ok('G5 "Not this month" hides the check until next month', !q('.r11g-hc') && JSON.parse(store.settings).healthCheck.all === true && R.hcRows().length === 0);
  // settings switch
  q('[data-tab=settings]') && q('[data-tab=settings]').click(); await wait(100);
  const sw = q('[data-act=r11g-hc-off]');
  if (sw) { sw.click(); await wait(120); ok('G5 Settings can turn the monthly check off', JSON.parse(store.settings).healthCheck.off === true && R.hcRows().length === 0); sw && q('[data-act=r11g-hc-off]').click(); await wait(120); ok('G5 ... and on again', !JSON.parse(store.settings).healthCheck.off); }
  else ok('G5 Settings has the monthly check switch', false, 'no switch');

  // ---------- G6: the Notes page ----------
  await openGoal('es');
  const nb = q('.gp-top [data-act=r11g-notes]');
  ok('G6 the goal page has a Notes button with a count', !!nb && /Notes\s*\d+/.test(txt(nb)), nb ? txt(nb) : '');
  nb.click(); await wait(120);
  ok('G6 one Notes page: back, search, 6 tabs', !!q('.r11g-np') && !!q('[data-act=r11g-nx]') && !!q('#r11g-q') && qa('.r11g-tabs [data-act=r11g-nt]').length === 6 && !q('#g-summary'));
  const its = R.items('es'), kinds = {}; its.forEach(i => { kinds[i.k] = (kinds[i.k] || 0) + 1; });
  ok('G6 everything together: comments, notes, sub-goal note, timeline note, links, results, details, mistakes, diary', kinds.Comment === 3 && kinds.Note === 2 && kinds['Sub-goal note'] === 1 && kinds['Timeline note'] === 1 && kinds.Link === 2 && kinds.Result === 1 && kinds.Detail === 1 && kinds.Mistake === 1 && kinds.Diary === 1 /* only the day with a sub-goal done; days with time only stay in the Diary tab */, JSON.stringify(kinds));
  ok('G6 "Everything" lists them, newest first, undated last', qa('.r11g-ni').length === its.length && its[0].day >= its[1].day && !its[its.length - 1].day);
  const lk = qa('.r11g-ni a').map(a => txt(a));
  ok('G6 links with short names (no long address on screen)', lk.indexOf('example.com/courses/…') >= 0 && lk.indexOf('Drive folder') >= 0 && lk.indexOf('youtube.com/watch') >= 0 && !lk.some(t => /https?:/.test(t)), lk.join(' | '));
  ok('G6 short names: host + first part', R.shortUrl('https://www.example.com/') === 'example.com' && R.shortUrl('https://a.org/x/y/z') === 'a.org/x/…');
  const qi = q('#r11g-q'); qi.focus(); qi.value = 'tutor'; fire(qi, 'input'); await wait(20);
  ok('G6 search within the goal: "tutor" finds the sub-goal comment', qa('.r11g-ni').length === 1 && /Past tenses/.test(txt(q('.r11g-ni'))) && /1 match/.test(txt(q('.r11g-cnt'))) && doc.activeElement === qi);
  qi.value = 'cafe'; fire(qi, 'input'); await wait(20);
  ok('G6 search ignores accents ("cafe" finds "Café")', qa('.r11g-ni').length === 1 && /Café session/.test(txt(q('.r11g-ni'))));
  qi.value = 'perez teacher'; fire(qi, 'input'); await wait(20);
  ok('G6 several words must all match (the detail "Teacher: Ms Pérez")', qa('.r11g-ni').length === 1 && /Detail/.test(txt(q('.r11g-ni'))));
  qi.value = 'zzz'; fire(qi, 'input'); await wait(20);
  ok('G6 nothing found says so', /Nothing found/.test(txt(q('#r11g-nb'))));
  q('[data-act=r11g-nt][data-t=diary]').click(); await wait(60);
  ok('G6 the Diary tab shows the diary card', !!q('#r11g-nb .dy-card') && q('#r11g-q').value === '');
  q('[data-act=r11g-nt][data-t=notes]').click(); await wait(60);
  ok('G6 Notes and links: the editable notes and links, files only as links', !!q('#r11g-nb #g-notes') && !!q('#r11g-nb #lk-add') && /not uploaded/.test(txt(q('#r11g-nb'))));
  q('[data-act=r11g-nt][data-t=results]').click(); await wait(60);
  ok('G6 Results and details tab', !!q('#r11g-nb .rs-card') && !!q('#r11g-nb .dt-card'));
  q('[data-act=r11g-nt][data-t=mist]').click(); await wait(60);
  ok('G6 Mistakes tab', !!q('#r11g-nb .r6-mist') && /ser vs estar/.test(txt(q('#r11g-nb'))));
  q('[data-act=r11g-nt][data-t=comments]').click(); await wait(60);
  ok('G6 Comments tab with the add box', !!q('#r11g-nb .cm-card form.cm-add'));
  q('[data-act=r11g-nx]').click(); await wait(100);
  ok('G6 back to the goal page', !!q('#g-summary') && !q('.r11g-np'));
  q('.gp-top [data-act=goal-menu]').click(); await wait(60); q('.modal [data-k=notes]').click(); await wait(100);
  ok('G6 also from the More menu', !!q('.r11g-np'));
  q('[data-tab=today]').click(); await wait(60); await openGoal('es');
  ok('G6 leaving the page and coming back shows the goal page again', !!q('#g-summary') && !q('.r11g-np'));

  // ---------- general ----------
  ok('no errors', errs.length === 0, errs.join(' | '));
  const secret = ['Integrals still hard', 'Passed the B1 test', 'Exam room 204'];
  ok('privacy: nothing of the notes or the result is logged', !logs.some(l => secret.some(s => l.indexOf(s) >= 0)), logs.filter(l => secret.some(s => l.indexOf(s) >= 0)).join(' | '));
  console.log(fail ? 'FAILED (' + fail + ')' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})();
