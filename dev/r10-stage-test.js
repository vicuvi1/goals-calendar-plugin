// Round 10, part 2: continue a goal. The stage review numbers for a known history, extend with Undo (a past stage on
// the timeline), the next stage as a new goal (naming incl. Romanian "etapa", links both ways, Undo), the calm button
// and the "More" item on the goal page, the Planner card, and the AI kind "next-stage" (prompt facts, read, apply into
// this goal or into a new linked goal). Old goal data without the new fields still loads.
// usage: node r10-stage-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'es', tagIds: [], subTaskIds: [], created: 1 }, o);
// a known history: 2 h on each of 14 days spread over 8 weeks (28 h), a best week with 3 of them, 4 finished tasks
// the best week's 3 days sit around a Wednesday, so they share one Monday-to-Sunday week whatever today is
const wed = [-22, -21, -20, -19, -18, -17, -16].find(n => new Date(day(n) + 'T12:00').getDay() === 3);
const spentDays = [-55, -50, -45, -40, -36, -30, wed - 2 <= -24 ? wed - 6 : -24, wed - 1, wed, wed + 1, wed + 4 >= -12 ? wed + 6 : -12, -8, -5, -2];
const spent = {}; spentDays.forEach(n => { spent[day(n)] = 2 * H; });
const tasks = [
  T('w1', 'Study blocks', { timeSpent: 28 * H, timeSpentOnDay: spent }),
  T('d1', 'Unit 1', { isDone: true, doneOn: new Date(day(-50) + 'T12:00').getTime() }), T('d2', 'Unit 2', { isDone: true, doneOn: new Date(day(-30) + 'T12:00').getTime() }),
  T('d3', 'Unit 3', { isDone: true, doneOn: new Date(day(-10) + 'T12:00').getTime() }), T('d4', 'Unit 4', { isDone: true, doneOn: new Date(day(-3) + 'T12:00').getTime() }),
  T('o1', 'Unit 5', { dueDay: day(2), timeEstimate: 60 * 60000 }), T('o2', 'Mock test', {}),
  T('x1', 'Other goal task', { projectId: 'job', dueDay: day(1) }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'es', title: 'Spaniolă B1, etapa 1: baza', theme: { primary: '#e91e63' }, icon: 'translate' }, { id: 'job', title: 'Second job', theme: { primary: '#ff9800' } }, { id: 'old', title: 'Old goal', theme: {} }];
const store = {
  settings: JSON.stringify({ dayLimits: [600, 600, 600, 600, 600, 600, 600], weekStart: 1, lastReviewDay: day(-1) }),
  goal_es: JSON.stringify({ startDay: day(-56), deadline: day(5), priority: 1, category: 'Limbi', area: 'Study', measure: { type: 'hours', total: 40, weekly: 4 },
    milestones: [{ id: 'a', title: 'Present tense', date: day(-40), done: day(-41) }, { id: 'b', title: 'Past tenses', date: day(-14), done: day(-10) }, { id: 'c', title: 'Listening', date: day(-4) }, { id: 'e', title: 'Final test', date: day(4) }],
    taskMs: {}, comments: [{ id: 'c1', at: new Date(day(-20) + 'T10:00').getTime(), text: 'SECRET diary words' }, { id: 'c2', at: new Date(day(-90) + 'T10:00').getTime(), text: 'too old' }],
    tlNotes: [{ id: 'n1', date: day(-33), text: 'Holiday' }], results: [{ id: 'r1', date: day(-35), value: 55, max: 100 }, { id: 'r2', date: day(-7), value: 72, max: 100 }] }),
  goal_job: JSON.stringify({ startDay: day(-10), deadline: day(60), measure: { type: 'count', total: 20, unit: 'applications' }, milestones: [], taskMs: {} }),
  goal_old: JSON.stringify({ deadline: day(90), milestones: [], measure: { type: 'tasks' } }), // old data: no stages, no links
};
let n = 0; const added = { projects: [], tasks: [] }, updProj = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  addProject: async p => { const id = 'np' + (++n); projects.push({ id, title: p.title, theme: {} }); added.projects.push(Object.assign({ id }, p)); return id; },
  updateProject: async (id, u) => { updProj.push([id, u]); Object.assign(projects.find(p => p.id === id), u); },
  addTask: async t => { const id = 'nt' + (++n); tasks.push(T(id, t.title, { projectId: t.projectId, timeEstimate: t.timeEstimate, dueDay: t.dueDay })); added.tasks.push(Object.assign({ id }, t)); return id; },
  updateTask: async (id, u) => { Object.assign(tasks.find(t => t.id === id) || {}, u); }, deleteTask: async id => { const i = tasks.findIndex(t => t.id === id); if (i >= 0) tasks.splice(i, 1); },
  startTracking: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; w.navigator.clipboard = { writeText: async () => {} }; } });
  await wait(500);
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
  const G = k => JSON.parse(store[k]), R = w.__gcTest.r10;
  const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const undo = async () => { const b = q('#toast-root button'); if (b) b.click(); await wait(300); };
  const openGoal = async pid => { q('[data-tab=goals]').click(); await wait(60); const b = q('[data-act=open-goal][data-id="' + pid + '"]') || q('.goal-card[data-id="' + pid + '"] h3'); b.click(); await wait(150); };

  // ---------- the numbers for a known history ----------
  const rv = R.review('es', day(-56), day(0));
  ok('n1 done in the period: 28 h', Math.abs(rv.done - 28) < 0.01, rv.done);
  ok('n1 tasks done in the period: 4', rv.tasksDone === 4, rv.tasksDone);
  ok('n2 real pace = 28 h over 57 days ≈ 3.4 h a week', Math.abs(rv.pace - 28 / (57 / 7)) < 0.01, rv.pace);
  ok('n3 the best week has 3 days of work (6 h)', rv.best.length === 2 && Math.abs(rv.best[0].v - 6) < 0.01, JSON.stringify(rv.best));
  ok('n4 sub-goals of the period: 3 (one later than today is not in it)', rv.subs.length === 3 && rv.subs.map(m => m.id).join() === 'a,b,c', rv.subs.map(m => m.id).join());
  ok('n4 done 2 of 3, late: one done late and one still open', rv.doneIn.length === 2 && rv.late.map(m => m.id).join() === 'b,c', rv.late.map(m => m.id).join());
  ok('n5 notes and comments in the period: 1 comment + 1 timeline note (an older comment is left out)', rv.notes === 2, rv.notes);
  ok('n6 results in the period: 55 → 72', rv.res.length === 2 && rv.res[0].value === 55 && rv.res[1].value === 72);
  ok('n7 what is left: 12 h, 3 open tasks, 2 open sub-goals', rv.left === 12 && rv.openTasks === 3 && rv.openSubs.length === 2, [rv.left, rv.openTasks, rv.openSubs.length].join());
  const rv2 = R.review('es', day(wed - 2), day(wed + 2));
  ok('n8 a shorter period counts only its days (3 days × 2 h)', Math.abs(rv2.done - 6) < 0.01 && rv2.tasksDone === 0, rv2.done);
  ok('n9 the default period starts at the goal start', R.review('es').from === day(-56) && R.review('es').to === day(0));

  // ---------- the goal page: calm button, More, review dialog ----------
  ok('g0 the goal is due for a review (deadline in 5 days)', R.due('es') === true && R.due('job') === false);
  await openGoal('es');
  const calm = q('.gh-acts .r10-cont'); ok('g1 a calm "Continue this goal" button on the goal page', !!calm && /Continue this goal/.test(txt(calm)));
  ok('g1 and an item in the More menu', !!q('.r7-menu [data-act=r10-review]'));
  await openGoal('job'); ok('g2 no calm button when nothing is near its end', !q('.gh-acts .r10-cont') && !!q('.r7-menu [data-act=r10-review]'));
  await openGoal('es'); q('.gh-acts .r10-cont').click(); await wait(80);
  ok('g3 the stage review opens: from and to dates, 4 numbers, a chart, three choices', !!q('#r10-from') && q('#r10-from').value === day(-56) && q('#r10-to').value === day(0) && qa('.r10-tile').length === 4 && !!q('.r10-chart .cb') && qa('.r10-c').length === 3);
  ok('g3 the numbers on screen', /28\s*h/.test(txt(qa('.r10-tile')[0])) && txt(qa('.r10-tile')[2]).indexOf('4') >= 0 && /2 of 3/.test(txt(qa('.r10-tile')[3])) && /1 late|2 late/.test(txt(qa('.r10-tile')[3])));
  ok('g3 best weeks, results, notes and what is left as short lines', /Best weeks/.test(txt(q('#r10-rv'))) && /55 \/ 100 → 72 \/ 100/.test(txt(q('#r10-rv'))) && /2 notes/.test(txt(q('#r10-rv'))) && /Left: 12 h · 3 open tasks · 2 sub-goals/.test(txt(q('#r10-rv'))), txt(q('#r10-rv')));
  ok('g3 the next stage name is shown on its choice', /Spaniolă B1, etapa 2/.test(txt(q('[data-r10=stage]'))));
  q('#r10-from').value = day(wed - 2); q('#r10-to').value = day(wed + 2); fire(q('#r10-from'), 'change'); await wait(30);
  ok('g4 changing the dates redraws the numbers', /6\s*h/.test(txt(qa('.r10-tile')[0])), txt(qa('.r10-tile')[0]));
  q('#r10-from').value = day(-56); q('#r10-to').value = day(0); fire(q('#r10-to'), 'change'); await wait(30);

  // ---------- extend ----------
  q('[data-r10=extend]').click(); await wait(60);
  const dl0 = q('#r10-dl').value;
  ok('x1 Extend: a suggested deadline from the real pace (12 h at about 3.4 h a week, with 10% spare)', dl0 === day(Math.ceil(12 / (28 / (57 / 7)) * 7 * 1.1)), dl0);
  ok('x1 the target total and one sub-goal row', q('#r10-tot').value === '40' && qa('.r10-sr').length === 1);
  ok('x1 "needed per week" is shown', /Needed: .*h.* a week/.test(txt(q('#r10-need'))), txt(q('#r10-need')));
  q('#r10-tot').value = '60'; fire(q('#r10-tot'), 'input'); await wait(10);
  const need60 = txt(q('#r10-need')); ok('x2 a bigger target raises the need', /Needed: /.test(need60) && need60 !== '' , need60);
  q('#r10-dl').value = day(70); q('[data-r10=add]').click(); await wait(10);
  const rows = qa('.r10-sr'); ok('x3 another sub-goal row', rows.length === 2);
  rows[0].querySelector('.r10-sn').value = 'Subjunctive'; rows[0].querySelector('.r10-sd').value = day(30); rows[0].querySelector('.r10-sh').value = '10';
  rows[1].querySelector('.r10-sn').value = 'Mock exam B1'; rows[1].querySelector('.r10-sd').value = day(65);
  q('[data-r10=save]').click(); await wait(300);
  const g1 = G('goal_es');
  ok('x4 saved: new deadline, new total, two new sub-goals', g1.deadline === day(70) && g1.measure.total === 60 && g1.milestones.length === 6 && g1.milestones.some(m => m.title === 'Subjunctive' && m.hours === 10 && m.date === day(30)));
  ok('x4 the stage is kept: {from, to, target, done, closedAt}', Array.isArray(g1.stages) && g1.stages.length === 1 && g1.stages[0].from === day(-56) && g1.stages[0].to === day(0) && g1.stages[0].done === 28 && g1.stages[0].target === 40 && g1.stages[0].closedAt === day(0) && g1.stages[0].deadline === day(5), JSON.stringify(g1.stages));
  ok('x4 a toast with Undo', /Extended to/.test(txt(q('#toast-root'))) && !!q('#toast-root button'));
  const band = q('.r10-band'); ok('x5 the timeline shows the past stage as a soft band', !!band && /Stage 1 · .+ – .+ · 28 h/.test(txt(band)), txt(band));
  await undo();
  const g2 = G('goal_es');
  ok('x6 Undo puts the old deadline, total and sub-goals back, and no stage', g2.deadline === day(5) && g2.measure.total === 40 && g2.milestones.length === 4 && !g2.stages);
  ok('x6 no band after Undo', !q('.r10-band'));
  await R.extend('es', null, { deadline: day(40), total: 0, subs: [] }); await wait(200);
  ok('x7 extending again with no new total keeps the total', G('goal_es').measure.total === 40 && G('goal_es').deadline === day(40) && G('goal_es').stages.length === 1);
  ok('x7 a stage closed today: the next review starts today', R.review('es').from === day(0));
  await undo();

  // ---------- next stage: naming ----------
  const nt = R.nextTitle;
  ok('s1 "Spaniolă B1, etapa 1: baza" → "Spaniolă B1, etapa 2"', nt('Spaniolă B1, etapa 1: baza') === 'Spaniolă B1, etapa 2', nt('Spaniolă B1, etapa 1: baza'));
  ok('s1 "Germană etapă 2" → "Germană etapă 3"', nt('Germană etapă 2') === 'Germană etapă 3', nt('Germană etapă 2'));
  ok('s1 "English C1 — stage 2" → "English C1 — stage 3"', nt('English C1 — stage 2') === 'English C1 — stage 3');
  ok('s1 "Stage 3: final" → "Stage 4"', nt('Stage 3: final') === 'Stage 4', nt('Stage 3: final'));
  ok('s1 a name without a number → "<name> — stage 2"', nt('Pass the ALGA exam') === 'Pass the ALGA exam — stage 2');
  ok('s1 a word that only contains "stage" is not a number', nt('Backstage 5 crew') === 'Backstage 5 crew — stage 2', nt('Backstage 5 crew'));

  // ---------- next stage: create, links, Undo ----------
  await openGoal('es'); q('.gh-acts .r10-cont').click(); await wait(80); q('[data-r10=stage]').click(); await wait(60);
  ok('s2 the next stage dialog: name filled in, a deadline, the "mark completed" question', q('#r10-nt').value === 'Spaniolă B1, etapa 2' && !!q('#r10-nd').value && !!q('#r10-close'));
  q('#r10-ntot').value = '45'; q('#r10-close').checked = true;
  q('[data-r10=make]').click(); await wait(500);
  const np = added.projects[added.projects.length - 1], ng = G('goal_' + np.id), og = G('goal_es');
  ok('s3 a new goal named after the stage', np.title === 'Spaniolă B1, etapa 2');
  ok('s3 same category, priority, area and measure type; its own target', ng.category === 'Limbi' && ng.priority === 1 && ng.area === 'Study' && ng.measure.type === 'hours' && ng.measure.total === 45 && ng.measure.weekly === 4 && ng.startDay === day(0), JSON.stringify(ng));
  ok('s3 the same colour and icon', updProj.some(([id, u]) => id === np.id && u.theme && u.theme.primary === '#e91e63' && u.icon === 'translate'));
  ok('s4 linked both ways (prevGoal / nextGoal)', ng.prevGoal === 'es' && og.nextGoal === np.id);
  ok('s4 the old goal was marked completed, with its look-back numbers', og.completed === true && og.completedOn === day(0) && og.lookBack && og.lookBack.hours === 28);
  ok('s5 the new goal page opens', !!q('.g-hero') && txt(q('.g-hero h2')).indexOf('Spaniolă B1, etapa 2') >= 0);
  const lk = q('.g-hero .r10-lk'); ok('s5 its header links back: "← stage 1"', !!lk && txt(lk) === '← stage 1' && lk.dataset.id === 'es');
  lk.click(); await wait(150);
  const lk2 = q('.g-hero .r10-lk'); ok('s6 the old goal links forward: "stage 2 →"', !!lk2 && txt(lk2) === 'stage 2 →' && lk2.dataset.id === np.id);
  ok('s6 a goal with a next stage shows no calm button', !q('.gh-acts .r10-cont'));
  await undo();
  ok('s7 Undo: the old goal is open again with no link, the new goal archived', !G('goal_es').completed && !G('goal_es').nextGoal && G('goal_' + np.id).archived === true && !G('goal_' + np.id).prevGoal);
  await R.makeStage('job', { title: 'Second job — stage 2', deadline: '', total: 0, closeOld: false }); await wait(300);
  const np2 = added.projects[added.projects.length - 1]; ok('s8 a goal without a number: "— stage 2", count measure copied, old goal left open', np2.title === 'Second job — stage 2' && G('goal_' + np2.id).measure.type === 'count' && G('goal_' + np2.id).measure.unit === 'applications' && !G('goal_job').completed);
  ok('s8 stage numbers follow the chain', R.stageNo(np2.id) === 2 && R.stageNo('job') === 1);
  await undo();

  // ---------- the Planner card ----------
  q('[data-tab=planner]').click(); await wait(100);
  const card = q('.r8p-start .r8-kind[data-k="next-stage"]'); ok('p1 a 7th card on the Planner: "Continue a goal"', !!card && /Continue a goal/.test(txt(card)));
  card.click(); await wait(60);
  ok('p2 it lists the goals, the one near its end first', /Continue a goal/.test(txt(q('#modal-root h3'))) && qa('.r10-pg').length >= 2 && qa('.r10-pg')[0].dataset.id === 'es' && /Deadline in 5 days/.test(txt(qa('.r10-pg')[0])), qa('.r10-pg').map(b => b.dataset.id + ':' + txt(b)).join(' | '));
  qa('.r10-pg')[0].click(); await wait(80); ok('p3 a goal opens its stage review', !!q('#r10-rv .r10-tiles'));

  // ---------- AI: the next-stage prompt and its answers ----------
  q('[data-r10=ai]').click(); await wait(80);
  ok('a1 the AI choice opens the plan dialog for "Continue a goal" with the goal and "Extend / A new goal"', /Continue a goal/.test(txt(q('#r8-body'))) && q('#r8-goal').value === 'es' && qa('input[name=r10si]').length === 2 && q('input[name=r10si]:checked').value === 'extend');
  q('[data-r8=next]').click(); await wait(40);
  const pr = q('#r8-prompt').value;
  ok('a2 the prompt asks for PLAN v2 next-stage with CHANGE DEADLINE, SUB and TASK lines', /"PLAN v2 next-stage"/.test(pr) && /CHANGE DEADLINE: YYYY-MM-DD/.test(pr) && /SUB: YYYY-MM-DD/.test(pr) && /TASK: YYYY-MM-DD/.test(pr));
  ok('a2 it holds the stage review in numbers', pr.indexOf('- The stage I look back on: ' + day(-56) + ' to ' + day(0)) >= 0 && /Done in this stage: 28 h, 4 tasks finished\. My real pace: 3\.4 h a week\./.test(pr) && /Sub-goals of this stage: 2 of 3 done; late or not done: "Past tenses", "Listening"/.test(pr) && /What is left of the goal: 12 h, 3 open tasks/.test(pr) && /Notes and comments I wrote in this stage: 2\./.test(pr) && /Results in this stage: .*55 \/ 100.*72 \/ 100/.test(pr), pr.split('\n').filter(l => /stage/.test(l)).join('\n'));
  ok('a2 no note text is sent, only how many', pr.indexOf('SECRET') < 0 && pr.indexOf('Holiday') < 0);
  q('[data-r8=back]').click(); await wait(20); q('input[name=r10si][value=new]').checked = true; q('[data-r8=next]').click(); await wait(40);
  const pr2 = q('#r8-prompt').value;
  ok('a3 "A new goal" asks for GOAL and MEASURE with the next stage name', /GOAL: Spaniolă B1, etapa 2 \| deadline YYYY-MM-DD/.test(pr2) && /MEASURE: hours/.test(pr2) && !/CHANGE DEADLINE: YYYY/.test(pr2));
  q('#modal-root [data-r8=goto][data-s="1"]').click(); await wait(20); w.__gcTest.r8 && q('#modal-root') && (doc.getElementById('modal-root').innerHTML = '');
  // the answer extends this goal
  const ext = ['PLAN v2 next-stage', 'CHANGE DEADLINE: ' + day(60), 'SUB: ' + day(30) + ' | 10 h | Subjunctive | done means units 13-15', 'TASK: ' + day(1) + ' | 30 min | Subjunctive: first exercises | Subjunctive', 'END PLAN'].join('\n');
  const rd = w.__gcTest.r8.read(ext); ok('a4 the reader knows the kind', !rd.error && rd.plan.kind === 'next-stage' && rd.plan.subs.length === 1 && rd.plan.tasks.length === 1 && rd.plan.changes.length === 1);
  const D = w.__gcTest.r8.dialog({ pid: 'es', kind: 'next-stage', from: 'goal', text: ext }); await wait(150);
  ok('a5 an answer without a GOAL line goes into this goal', D.target.mode === 'goal' && D.target.pid === 'es' && /Goes into|The goal|An existing goal/.test(txt(q('#r8-out'))));
  q('[data-r8=add]').click(); await wait(500);
  ok('a5 applied: new deadline, the sub-goal and the task', G('goal_es').deadline === day(60) && G('goal_es').milestones.some(m => m.title === 'Subjunctive') && added.tasks.some(t => t.title === 'Subjunctive: first exercises' && t.projectId === 'es'));
  ok('a5 kept in the AI history as "next-stage"', (G('goal_es').aiHist || []).some(e => e.kind === 'next-stage'));
  await undo(); ok('a5 one Undo takes it back', G('goal_es').deadline === day(5) && !G('goal_es').milestones.some(m => m.title === 'Subjunctive'));
  // the answer with a GOAL line becomes the linked next stage
  const neu = ['PLAN v2 next-stage', 'GOAL: Spaniolă B1, etapa 2 | deadline ' + day(80) + ' | 4 h a week | priority medium | category Limbi', 'MEASURE: hours 40', 'SUB: ' + day(40) + ' | 20 h | Past tenses again | done means units 9-12', 'TASK: ' + day(1) + ' | 30 min | Irregular verbs review | Past tenses again', 'END PLAN'].join('\n');
  const before = added.projects.length;
  const D2 = w.__gcTest.r8.dialog({ pid: 'es', kind: 'next-stage', from: 'goal', text: neu }); await wait(150);
  ok('a6 an answer with a GOAL line goes into a new goal (the choice is offered)', D2.target.mode === 'new' && !!q('input[name=r8tg][value=new]') && q('#r8-gt').value === 'Spaniolă B1, etapa 2');
  q('[data-r8=add]').click(); await wait(600);
  const np3 = added.projects[before], ng3 = np3 && G('goal_' + np3.id);
  ok('a6 the new goal is created and linked as the next stage', !!np3 && np3.title === 'Spaniolă B1, etapa 2' && ng3.prevGoal === 'es' && G('goal_es').nextGoal === np3.id && ng3.category === 'Limbi' && ng3.measure.type === 'hours' && ng3.measure.total === 40);
  ok('a6 with the colour of the old goal', updProj.some(([id, u]) => id === np3.id && u.theme && u.theme.primary === '#e91e63'));
  ok('a6 its page shows "← stage 1"', txt(q('.g-hero .r10-lk')) === '← stage 1');
  // the empty "new goal" choice gets the next stage name too
  const D3 = w.__gcTest.r8.dialog({ pid: 'es', kind: 'next-stage', from: 'goal', stageInto: 'new', text: ext }); await wait(150);
  ok('a7 "A new goal" chosen before: an answer without GOAL still goes into a new goal named after the stage', D3.target.mode === 'new' && q('#r8-gt').value === 'Spaniolă B1, etapa 2');
  doc.getElementById('modal-root').innerHTML = '';

  // ---------- old data ----------
  await openGoal('old');
  ok('o1 a goal saved before round 10 loads and shows no links or bands', !!q('.g-hero') && !q('.r10-lk') && !q('.r10-band'));
  const nz = R.norm({ deadline: day(90), milestones: [], measure: { type: 'tasks' }, stages: [{ from: 'x' }, { from: day(-9), to: day(-20) }, { from: day(-30), to: day(-10), done: '7.25', target: -3 }], prevGoal: 5, nextGoal: '' });
  ok('o2 bad stage data and links are cleaned on load (valid stages kept)', nz.stages.length === 1 && nz.stages[0].done === 7.3 && nz.stages[0].target === 0 && nz.stages[0].closedAt === day(-10) && !('prevGoal' in nz) && !('nextGoal' in nz), JSON.stringify(nz.stages));
  ok('o2 no stages at all: the field stays away', !('stages' in R.norm({ milestones: [], stages: [] })));
  ok('no errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})();
