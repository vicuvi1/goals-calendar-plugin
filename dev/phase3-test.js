// Phase 3 tests: cross-goal auto-planner + repeat-block capacity subtraction,
// Estimate Reality Check (Today + live planner toggle), recent-weighted forecast +
// "If I finish today" preview, simple task dependencies (cycle check, st.next, planner),
// and energy/time-of-day matching (Today grouping + high-focus day balancing).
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

async function runTests() {
  // Build 14 days of recent work (days -13..0: 2h/day on days -13..-1 => 26h in recent 14d, 0h in prior 14d)
  const spentRecent = {};
  for (let i = -13; i <= -1; i++) spentRecent[day(i)] = 2 * 3600000;

  const projects = [
    { id: 'INBOX_PROJECT', title: 'Inbox', theme: {} },
    { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } },
    { id: 'p2', title: 'Second Job', theme: { primary: '#2196f3' } },
  ];
  let nextId = 100;
  const tasks = [
    // Historical done tasks with 1.5x reality factor (60m est, 90m spent each)
    { id: 'h1', title: 'Past drill 1', projectId: 'p1', isDone: true, doneOn: Date.now() - 2 * 86400000, timeEstimate: 60 * 60000, timeSpent: 90 * 60000, timeSpentOnDay: spentRecent, subTaskIds: [] },
    { id: 'h2', title: 'Past drill 2', projectId: 'p1', isDone: true, doneOn: Date.now() - 86400000, timeEstimate: 60 * 60000, timeSpent: 90 * 60000, timeSpentOnDay: {}, subTaskIds: [] },
    // Open tasks on today for Today timeline + Impact preview + Reality Check
    { id: 'td_lo', title: 'Organize flashcards', projectId: 'p1', isDone: false, dueDay: day(0), timeEstimate: 30 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
    { id: 'td_hi', title: 'Deep grammar essay', projectId: 'p1', isDone: false, dueDay: day(0), timeEstimate: 90 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
    // Dependency test on p2: depB is scheduled earlier (day 1) than depA (day 2), so st.next MUST skip blocked depB and choose depA
    { id: 'depB', title: 'Submit portfolio', projectId: 'p2', isDone: false, dueDay: day(1), timeEstimate: 30 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
    { id: 'depA', title: 'Polish resume', projectId: 'p2', isDone: false, dueDay: day(2), timeEstimate: 30 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
    // Backlog tasks for cross-goal planner + energy balancing + dependency skipping
    { id: 'bk_ms', title: 'Mock speaking test', projectId: 'p1', isDone: false, dueDay: null, timeEstimate: 60 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [], created: 10 },
    { id: 'bk_hi2', title: 'System design prep', projectId: 'p2', isDone: false, dueDay: null, timeEstimate: 60 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [], created: 20 },
    { id: 'bk_ext', title: 'Wait for recruiter', projectId: 'p2', isDone: false, dueDay: null, timeEstimate: 30 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [], created: 30 },
    { id: 'bk_locked', title: 'Follow-up email', projectId: 'p2', isDone: false, dueDay: null, timeEstimate: 30 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [], created: 40 },
    // External unscheduled blocker in a paused/other check? Let's test in-batch dep ordering: bk_locked waits on bk_ext, AND also test unscheduled external blocker in single-goal plan!
  ];
  const repeatCfgs = {
    entities: {
      rep1: { id: 'rep1', projectId: 'p1', title: 'Daily vocab', isPaused: false, repeatCycle: 'DAILY', repeatEvery: 1, startDate: day(1), defaultEstimate: 60 * 60000 },
    },
  };
  const store = {
    settings: JSON.stringify({ dailyLimitMin: 120, weekendLimitMin: 120, weekStart: 1, defaultEstMin: 30, useRealEst: false, peakFocus: 'morning' }),
    goal_p1: JSON.stringify({
      deadline: day(45), startDay: day(-27), priority: 2,
      measure: { type: 'hours', total: 100, unit: '', weekly: 10 },
      milestones: [{ id: 'm1', title: 'Mock exam', date: day(5) }],
      taskMs: { bk_ms: 'm1' },
      deps: {},
      taskEnergy: { td_hi: 'high', td_lo: 'low', bk_ms: 'high' },
      log: {},
    }),
    goal_p2: JSON.stringify({
      deadline: day(30), startDay: day(-10), priority: 1,
      measure: { type: 'tasks', total: 0, unit: '', weekly: 3 },
      milestones: [],
      taskMs: {},
      deps: { depB: 'depA', bk_locked: 'bk_ext' },
      taskEnergy: { bk_hi2: 'high' },
      log: {},
    }),
  };

  const api = {
    getTasks: async () => tasks.map(t => ({ ...t, timeSpentOnDay: { ...(t.timeSpentOnDay || {}) } })),
    getArchivedTasks: async () => [],
    getAllProjects: async () => projects.map(p => ({ ...p })),
    getAppState: async () => ({ taskRepeatCfgs: repeatCfgs }),
    getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null,
    persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, patch) => {
      const t = tasks.find(x => x.id === id);
      if (t) Object.assign(t, patch);
    },
    addTask: async o => {
      const id = 'new_' + (++nextId);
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

  // --- 3.1 Repeat-block capacity check ---
  ok('repeatMinutesOn(today) is 0 and repeatMinutesOn(tomorrow) is 60m',
    w.__gcTest.repeatMinutesOn(day(0)) === 0 && w.__gcTest.repeatMinutesOn(day(1)) === 60,
    'today=' + w.__gcTest.repeatMinutesOn(day(0)) + ' tomorrow=' + w.__gcTest.repeatMinutesOn(day(1)));

  // --- 3.2 Personal Estimate Reality Check ---
  ok('effectiveEstFactor computes 1.5x from finished tasks', w.__gcTest.effectiveEstFactor('p1') === 1.5, String(w.__gcTest.effectiveEstFactor('p1')));
  const heroText = doc.querySelector('.hero-load').textContent;
  ok('Today hero displays Realistic for you scaled estimate (3h instead of 2h)',
    heroText.includes('Realistic for you') && heroText.includes('3h') && heroText.includes('1.5×'),
    heroText);

  // --- 3.3 Recent-Weighted Forecast + Live "If I Finish Today" Preview ---
  const st1 = w.__gcTest.status('p1');
  // 26h in last 14d (1.857h/d), 0h in prior 14d => weighted rate = 0.65 * 1.857 = 1.207h/d => ~8.45h/wk (vs flat 6.5h/wk)
  ok('Recent-weighted forecast responds faster to last 14 days (> 8.0 h/wk vs 6.5 flat)',
    st1.fc && st1.fc.weighted === true && st1.fc.perWeek > 8.0 && st1.fc.recent14Week > 12.5,
    JSON.stringify({ perWeek: st1.fc && st1.fc.perWeek, r14: st1.fc && st1.fc.recent14Week }));
  const impacts = w.__gcTest.todayImpactPreview();
  ok('todayImpactPreview computes days gained for finishing today',
    impacts.length >= 1 && impacts[0].pid === 'p1' && impacts[0].daysGained >= 1,
    JSON.stringify(impacts));
  const impBar = doc.querySelector('.impact-bar');
  ok('Today view renders "If you finish today\'s plan" banner',
    !!impBar && impBar.textContent.includes('Spanish B2') && impBar.textContent.includes('earlier'),
    impBar ? impBar.textContent : 'missing');

  // --- 3.4 Task Dependencies ---
  ok('createsDepCycle detects direct and indirect cycles',
    w.__gcTest.createsDepCycle('p2', 'depA', 'depB') === true && w.__gcTest.createsDepCycle('p2', 'depA', 'depA') === true && w.__gcTest.createsDepCycle('p2', 'depA', 'bk_ext') === false);
  const st2 = w.__gcTest.status('p2');
  ok('status(p2).next skips blocked depB (day 1) and recommends unlocked depA (day 2)',
    st2.next && st2.next.id === 'depA',
    st2.next ? st2.next.id : 'null');

  // --- 3.5 Energy & Time-of-Day Grouping on Today ---
  const slotsBefore = [...doc.querySelectorAll('.tl-slot')].map(el => el.textContent.trim());
  const rowsBefore = [...doc.querySelectorAll('.tl-row')].map(el => el.textContent);
  ok('Today timeline groups untimed tasks by energy into Morning Peak Focus & Evening Low Energy',
    slotsBefore.includes('Morning · Peak focus') && slotsBefore.includes('Evening · Low energy') && rowsBefore[0].includes('Deep grammar essay') && rowsBefore[1].includes('Organize flashcards'),
    JSON.stringify(slotsBefore));

  // Switch peakFocus in Settings to 'evening' and verify Today re-orders slots
  doc.querySelector('.tab[data-tab="settings"]').click();
  await wait(40);
  doc.querySelector('#set-peak').value = 'evening';
  doc.querySelector('#set-defest').value = '45';
  doc.querySelector('#set-realest').checked = true;
  doc.querySelector('[data-act="save-settings"]').click();
  await wait(60);
  const savedSet = JSON.parse(store.settings);
  ok('Settings persists peakFocus, defaultEstMin, and useRealEst',
    savedSet.peakFocus === 'evening' && savedSet.defaultEstMin === 45 && savedSet.useRealEst === true,
    JSON.stringify(savedSet));
  doc.querySelector('.tab[data-tab="today"]').click();
  await wait(40);
  const slotsAfter = [...doc.querySelectorAll('.tl-slot')].map(el => el.textContent.trim());
  const rowsAfter = [...doc.querySelectorAll('.tl-row')].map(el => el.textContent);
  ok('Switching Peak focus to Evening puts Low energy ahead of Evening Peak focus',
    slotsAfter.includes('Afternoon · Low energy') && slotsAfter.includes('Evening · Peak focus') && rowsAfter[0].includes('Organize flashcards') && rowsAfter[1].includes('Deep grammar essay'),
    JSON.stringify(slotsAfter));

  // --- 3.1 + 3.2 + 3.4 + 3.5 Cross-Goal Auto-Planner ("Plan my week") ---
  // Turn useRealEst back to false via checkbox test inside preview
  doc.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  const planAllBtn = doc.querySelector('[data-act="plan-all"]');
  ok('Goals header shows Plan my week button', !!planAllBtn);
  planAllBtn.click();
  await wait(50);
  const modal = doc.querySelector('#modal-root .modal');
  const realCb = modal && modal.querySelector('#pl-real');
  ok('Plan preview shows live Estimate Reality toggle checked by default (from Settings)',
    !!realCb && realCb.checked === true && modal.textContent.includes('1.5×'));
  // Uncheck reality toggle to verify clean 60m math + repeating block subtraction + deep-focus balancing
  realCb.checked = false;
  realCb.dispatchEvent(new w.Event('change', { bubbles: true }));
  await wait(40);
  const previewText = modal.querySelector('#pl-body').textContent;
  ok('Plan preview accounts for repeating blocks ("incl. 1h repeating")',
    previewText.includes('incl. 1h repeating'),
    previewText.slice(0, 260));
  // Apply plan and inspect resulting dueDays!
  modal.querySelector('[data-ok]').click();
  await wait(180);

  const bkMs = tasks.find(x => x.id === 'bk_ms');
  const bkHi2 = tasks.find(x => x.id === 'bk_hi2');
  const bkExt = tasks.find(x => x.id === 'bk_ext');
  const bkLocked = tasks.find(x => x.id === 'bk_locked');
  // Today already has 120m (= dailyLimitMin 120m).
  // Day 1 has 60m repeat + 30m depB = 90m load -> only 30m free! So 60m bk_ms cannot fit on day 0 or day 1 -> lands on day 2 or 3 (Wait: day 2 has 60m repeat + 30m depA = 90m -> only 30m free! Day 3 has 60m repeat -> 60m free -> bk_ms (high) lands on day 3! And bk_hi2 (high) balances onto day 4 because day 3 already has high-focus bk_ms AND capacity!)
  ok('Cross-goal planner respects existing load + repeating blocks and balances deep-focus tasks on separate days',
    bkMs.dueDay === day(3) && bkHi2.dueDay === day(4) && bkMs.dueDay < bkHi2.dueDay,
    JSON.stringify({ bk_ms: bkMs.dueDay, bk_hi2: bkHi2.dueDay, bk_ext: bkExt.dueDay, bk_locked: bkLocked.dueDay }));
  ok('Planner schedules prerequisite bk_ext before or same day as dependent bk_locked',
    !!bkExt.dueDay && !!bkLocked.dueDay && bkExt.dueDay <= bkLocked.dueDay,
    bkExt.dueDay + ' <= ' + bkLocked.dueDay);

  // Verify blocked task badge & Quick-Add energy selector on Goal detail
  doc.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  doc.querySelector('.goal-card[data-id="p2"]').click();
  await wait(40);
  const detailText = doc.querySelector('#view').textContent;
  ok('Goal detail renders waiting-on dependency tag on blocked task depB',
    detailText.includes('waiting on Polish resume'));
  const qaEn = doc.querySelector('#qa-en');
  ok('Goal detail Quick-Add includes Energy selector (#qa-en)', !!qaEn);
  doc.querySelector('#qa-title').value = 'Practice coding round';
  qaEn.value = 'high';
  doc.querySelector('#qa').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await wait(120);
  const g2Saved = JSON.parse(store.goal_p2);
  const added = tasks.find(x => x.title === 'Practice coding round');
  ok('Quick-Add saves energy tag into goal taskEnergy',
    !!added && g2Saved.taskEnergy && g2Saved.taskEnergy[added.id] === 'high',
    JSON.stringify(g2Saved.taskEnergy));

  // Test moveDialog dependency & energy editing
  doc.querySelector('.tab[data-tab="calendar"]').click();
  await wait(40);
  const chipA = doc.querySelector('.chip[data-id="depA"]');
  chipA.click();
  await wait(40);
  const mvDep = doc.querySelector('#mv-dep');
  const mvEn = doc.querySelector('#mv-en');
  ok('moveDialog renders Waits-for (#mv-dep) and excludes cycle-creating depB',
    !!mvDep && !!mvEn && !mvDep.querySelector('option[value="depB"]'));
  mvEn.value = 'low';
  mvEn.dispatchEvent(new w.Event('change', { bubbles: true }));
  await wait(60);
  ok('Changing energy in moveDialog persists to goal taskEnergy',
    JSON.parse(store.goal_p2).taskEnergy.depA === 'low');
}

runTests().then(() => {
  if (fail) { console.error(fail + ' FAILED'); process.exit(1); }
  console.log('ALL PHASE 3 CHECKS PASSED');
}).catch(err => { console.error(err); process.exit(1); });
