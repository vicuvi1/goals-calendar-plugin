// Phase 7 tests: Weekly AI Review brief + paste-back adjustment parser & applier,
// Big Task Breakdown (default + pasted steps), and Optional BYOK Live AI Coach chat with mocked fetch.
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
  let nextId = 300;
  const projects = [
    { id: 'INBOX_PROJECT', title: 'Inbox', theme: {} },
    { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } },
  ];
  const tasks = [
    { id: 't1', title: 'Slipped essay', projectId: 'p1', isDone: false, dueDay: day(-2), timeEstimate: 60 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
    { id: 't2', title: 'Prepare technical interview', projectId: 'p1', isDone: false, dueDay: day(0), timeEstimate: 120 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
  ];
  const store = {
    settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1 }),
    goal_p1: JSON.stringify({
      deadline: day(45), startDay: day(-10),
      measure: { type: 'hours', total: 60, unit: '', weekly: 5 },
      log: {},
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

  let fetchCalls = 0;
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'http://localhost/',
    beforeParse(w) {
      w.PluginAPI = api;
      w.scrollTo = () => {};
      w.fetch = async (url, init) => {
        fetchCalls++;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{
              content: {
                parts: [{
                  text: 'You can hit B2 if you add 1h/week!\n```json\n{"summary":"Bump target slightly.","actions":[{"type":"set_weekly","goal":"Spanish B2","weekly":7}]}\n```',
                }],
              },
            }],
          }),
        };
      };
    },
  });
  const w = dom.window, doc = w.document;
  await wait(300);

  // 1. Weekly AI Review brief & paste-back applier
  const brief = w.__gcTest.weeklyAiBrief();
  ok('weeklyAiBrief includes goal progress, slipped task, and JSON schema',
    brief.includes('Spanish B2') && brief.includes('Slipped essay') && brief.includes('"actions"'));

  doc.querySelector('.tab[data-tab="review"]').click();
  await wait(40);
  doc.querySelector('[data-act="ai-review"]').click();
  await wait(40);
  const aiJson = 'Here is my advice:\n```json\n' + JSON.stringify({
    summary: 'Move slipped essay to tomorrow and add a short vocab drill.',
    actions: [
      { type: 'reschedule', task: 'Slipped essay', day: day(1) },
      { type: 'add_task', goal: 'Spanish B2', title: '15m speaking warmup', minutes: 15, day: day(0) },
      { type: 'set_weekly', goal: 'Spanish B2', weekly: 6 },
    ],
  }) + '\n```';
  doc.querySelector('#wr-in').value = aiJson;
  doc.querySelector('#wr-in').dispatchEvent(new w.Event('input', { bubbles: true }));
  doc.querySelector('#modal-root [data-check]').click();
  await wait(30);
  ok('Weekly AI Review previews all 3 parsed actions with checkboxes',
    doc.querySelectorAll('[data-ai-act]').length === 3);
  doc.querySelector('#modal-root [data-check]').click();
  await wait(140);
  ok('Applying AI Review suggestions reschedules task, adds new task, and updates weekly target',
    tasks.find(x => x.id === 't1').dueDay === day(1) &&
    tasks.some(x => x.title === '15m speaking warmup' && x.projectId === 'p1') &&
    JSON.parse(store.goal_p1).measure.weekly === 6);

  // 2. Break Down This Big Task helper
  const steps = w.__gcTest.parseBreakdownSteps('1. Review algorithms 30m\n2. Solve 2 array problems 45m\n3. Mock interview 1h');
  ok('parseBreakdownSteps parses numbered lines and minutes/hours',
    steps.length === 3 && steps[0].minutes === 30 && steps[1].minutes === 45 && steps[2].minutes === 60,
    JSON.stringify(steps));
  doc.querySelector('.tab[data-tab="calendar"]').click();
  await wait(40);
  doc.querySelector('.chip[data-id="t2"]').click();
  await wait(40);
  doc.querySelector('#modal-root [data-bd]').click();
  await wait(40);
  doc.querySelector('#bd-lines').value = 'Read job spec 20m\nPractice 3 behavioral answers 30m';
  doc.querySelector('#modal-root [data-ok]').click();
  await wait(140);
  ok('Break down modal creates small steps and schedules step #1 for today',
    tasks.some(x => x.title === 'Read job spec' && x.dueDay === day(0) && x.timeEstimate === 20 * 60000) &&
    tasks.some(x => x.title === 'Practice 3 behavioral answers' && x.dueDay === null && x.timeEstimate === 30 * 60000));

  // 3. Optional BYOK Live AI Side Chat (API key stays in localStorage ONLY, never synced settings)
  doc.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  doc.querySelector('[data-act="ai-chat"]').click();
  await wait(40);
  doc.querySelector('#ai-key').value = 'test-local-key-123';
  doc.querySelector('[data-ai-save]').click();
  await wait(20);
  ok('BYOK API key saved only in localStorage and NOT in synced settings',
    w.localStorage.getItem('gc_ai_cfg_v1').includes('test-local-key-123') && !JSON.stringify(store).includes('test-local-key-123'));
  doc.querySelector('#ai-q').value = 'Can I reach B2?';
  doc.querySelector('#ai-send').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await wait(120);
  ok('Live AI Chat calls provider API and renders Apply action card inside reply',
    fetchCalls === 1 && doc.querySelector('#ai-msgs').textContent.includes('hit B2') && !!doc.querySelector('[data-ai-apply="1"]'));
  doc.querySelector('[data-ai-apply="1"]').click();
  await wait(120);
  ok('Clicking Apply inside AI chat bubble applies weekly target = 7',
    JSON.parse(store.goal_p1).measure.weekly === 7);
}

run().then(() => {
  if (fail) { console.error(fail + ' FAILED'); process.exit(1); }
  console.log('ALL PHASE 7 CHECKS PASSED');
}).catch(err => { console.error(err); process.exit(1); });
