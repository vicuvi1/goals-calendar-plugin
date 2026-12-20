// Phase 4 tests: Job Search Pipeline + Follow-ups, Exam Readiness + Mock Scores + Spaced Revision,
// Language Skill Balance Bar + neglect warning, and Streak Shield bridging missed rest days.
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');

const htmlPath = process.argv[2] || path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const d = new Date();
const day = n => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
};
const wait = ms => new Promise(r => setTimeout(r, ms));

let fail = 0;
const ok = (name, cond, extra) => {
  if (!cond) fail++;
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
};

async function run() {
  let nextId = 50;
  const projects = [
    { id: 'INBOX_PROJECT', title: 'Inbox', theme: {} },
    { id: 'p_job', title: 'Second Job', theme: { primary: '#2196f3' } },
    { id: 'p_exam', title: 'Pass Exams', theme: { primary: '#4caf50' } },
    { id: 'p_lang', title: 'Spanish B2', theme: { primary: '#e91e63' } },
  ];
  const tasks = [
    // Active days -3 and -2 (missed yesterday -1 -> streak would be 0 without shield, 2 WITH shield on -1!)
    { id: 'l1', title: 'Grammar drills', projectId: 'p_lang', isDone: true, doneOn: Date.now() - 2 * 86400000, timeEstimate: 120 * 60000, timeSpent: 180 * 60000, timeSpentOnDay: { [day(-3)]: 90 * 60000, [day(-2)]: 90 * 60000 }, subTaskIds: [] },
    { id: 'l2', title: 'Speaking tutor', projectId: 'p_lang', isDone: false, dueDay: day(0), timeEstimate: 30 * 60000, timeSpent: 10 * 60000, timeSpentOnDay: {}, subTaskIds: [] },
  ];
  const store = {
    settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1, streakShieldsPerMonth: 2, shieldDays: {} }),
    goal_p_job: JSON.stringify({
      deadline: day(60), startDay: day(-10), mode: 'job',
      measure: { type: 'count', total: 30, unit: 'applications', weekly: 5 },
      jobItems: [
        { id: 'j1', company: 'Acme Corp', role: 'Dev', stage: 'applied', appliedOn: day(-8), followUpOn: day(-1), note: '' },
        { id: 'j2', company: 'Beta Inc', role: 'QA', stage: 'interview', appliedOn: day(-6), followUpOn: day(1), note: '' },
      ],
      log: { [day(-8)]: 1, [day(-6)]: 1 },
    }),
    goal_p_exam: JSON.stringify({
      deadline: day(40), startDay: day(-5), mode: 'exam', examTarget: 10, examScale: 10,
      examScores: [{ id: 'e1', label: 'Mock 1', score: 7.5, day: day(-4) }],
      measure: { type: 'tasks', total: 0, unit: '', weekly: 4 },
    }),
    goal_p_lang: JSON.stringify({
      deadline: day(90), startDay: day(-10), mode: 'lang',
      measure: { type: 'hours', total: 100, unit: '', weekly: 6 },
      taskSkill: { l1: 'Grammar', l2: 'Speaking' },
    }),
  };

  const api = {
    getTasks: async () => tasks.map(t => ({ ...t, timeSpentOnDay: { ...(t.timeSpentOnDay || {}) } })),
    getArchivedTasks: async () => [],
    getAllProjects: async () => projects.map(p => ({ ...p })),
    getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null,
    persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, patch) => { const t = tasks.find(x => x.id === id); if (t) Object.assign(t, patch); },
    addTask: async o => {
      const id = 't_' + (++nextId);
      tasks.push({ id, title: o.title, projectId: o.projectId || null, isDone: false, dueDay: o.dueDay || null, timeEstimate: o.timeEstimate || 0, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] });
      return id;
    },
    registerHook: () => Promise.resolve(),
    Hooks: {},
  };

  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'http://localhost/',
    beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; },
  });
  const w = dom.window, doc = w.document;
  await wait(300);

  // 1. Streak shield rescues streak across missed yesterday
  const stBefore = w.__gcTest.streak();
  ok('Without shield on missed yesterday, streak is 0', stBefore.n === 0 && stBefore.shieldsLeft === 2, JSON.stringify(stBefore));
  doc.querySelector('[data-act="use-shield"]').click();
  await wait(40);
  doc.querySelector('[data-sh-on="' + day(-1) + '"]').click();
  await wait(60);
  const stAfter = w.__gcTest.streak();
  ok('Shielding yesterday bridges the gap and restores 2-day streak', stAfter.n === 2 && stAfter.shieldsLeft === 1, JSON.stringify(stAfter));

  // 2. Today follow-up nudge for due job application
  const fuCard = doc.querySelector('.fu-card');
  ok('Today renders Follow-ups due card for Acme Corp', !!fuCard && fuCard.textContent.includes('Acme Corp'));
  doc.querySelector('[data-act="job-reply"][data-id="j1"]').click();
  await wait(60);
  ok('Clicking Got reply advances j1 to reply and clears follow-up card',
    JSON.parse(store.goal_p_job).jobItems.find(x => x.id === 'j1').stage === 'reply' && !doc.querySelector('.fu-card'));

  // 3. Job search pipeline modal + auto-count sync
  doc.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  doc.querySelector('.goal-card[data-id="p_job"]').click();
  await wait(40);
  ok('Job goal renders funnel with Applied/Replies/Interviews', doc.querySelector('.funnel').textContent.includes('Applied'));
  doc.querySelector('[data-act="job-add"]').click();
  await wait(40);
  doc.querySelector('#ja-co').value = 'Gamma Labs';
  doc.querySelector('#ja-role').value = 'Fullstack';
  doc.querySelector('#ja-form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await wait(80);
  const gJob = JSON.parse(store.goal_p_job);
  ok('Adding application saves jobItem and increments count log for today',
    gJob.jobItems.length === 3 && gJob.log[day(0)] === 1,
    JSON.stringify({ n: gJob.jobItems.length, todayLog: gJob.log[day(0)] }));

  // 4. Exam readiness: log mock score + spaced revision generator
  doc.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  doc.querySelector('.goal-card[data-id="p_exam"]').click();
  await wait(40);
  ok('Exam goal renders Exam readiness card with Mock 1 score', doc.querySelector('.mode-card').textContent.includes('7.5 / 10'));
  doc.querySelector('[data-act="exam-score"]').click();
  await wait(40);
  doc.querySelector('#es-lbl').value = 'Mock 2';
  doc.querySelector('#es-val').value = '9.2';
  doc.querySelector('#es-form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await wait(60);
  ok('Logging mock score saves 9.2 and updates latest score display',
    JSON.parse(store.goal_p_exam).examScores.length === 2 && doc.querySelector('.mode-card').textContent.includes('9.2 / 10'));
  doc.querySelector('[data-act="spaced-rev"]').click();
  await wait(40);
  doc.querySelector('#sr-topic').value = 'Linear Algebra';
  doc.querySelector('#sr-form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await wait(140);
  const revTasks = tasks.filter(t => t.title.includes('Linear Algebra'));
  ok('Spaced revision creates 3 review tasks at +3d, +7d, +14d',
    revTasks.length === 3 && revTasks[0].dueDay === day(3) && revTasks[1].dueDay === day(7) && revTasks[2].dueDay === day(14),
    JSON.stringify(revTasks.map(t => [t.title, t.dueDay])));

  // 5. Language skill balance bar + neglect warning + Quick-Add skill tag
  const sb = w.__gcTest.skillBreakdown('p_lang');
  ok('Skill breakdown flags neglected skill when Grammar dominates (>90%)',
    sb.total > 0 && !!sb.neglected && sb.neglected.name !== 'Grammar',
    JSON.stringify(sb));
  doc.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  doc.querySelector('.goal-card[data-id="p_lang"]').click();
  await wait(40);
  ok('Language goal renders Skill balance card and Quick-Add skill selector',
    doc.querySelector('.mode-card').textContent.includes('Skill balance') && !!doc.querySelector('#qa-skill'));
  doc.querySelector('#qa-title').value = 'Podcast shadowing';
  doc.querySelector('#qa-skill').value = 'Listening';
  doc.querySelector('#qa').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await wait(120);
  const added = tasks.find(t => t.title === 'Podcast shadowing');
  ok('Quick-Add saves taskSkill on language goal',
    !!added && JSON.parse(store.goal_p_lang).taskSkill[added.id] === 'Listening');
}

run().then(() => {
  if (fail) { console.error(fail + ' FAILED'); process.exit(1); }
  console.log('ALL PHASE 4 CHECKS PASSED');
}).catch(err => { console.error(err); process.exit(1); });
