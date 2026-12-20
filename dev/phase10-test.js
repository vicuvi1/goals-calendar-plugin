// Phase 10 tests: Daily Habits strip (create, toggle, streak, 7-day dots, celebrate on all done, hide toggle),
// Upgraded Focus Room (Pomodoro presets 25/5 & 50/10, offline ambient focus sound toggle + stop on exit),
// and "What tripped me up?" study/mistake note capture (from Focus Room and Goal Detail).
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
  const projects = [
    { id: 'INBOX_PROJECT', title: 'Inbox', theme: {} },
    { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } },
  ];
  const tasks = [
    { id: 't1', title: 'Subjunctive drill', projectId: 'p1', isDone: false, dueDay: day(0), timeEstimate: 30 * 60000, timeSpent: 0, timeSpentOnDay: {}, subTaskIds: [] },
  ];
  const store = {
    settings: JSON.stringify({
      dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1,
      habits: [{ id: 'h1', title: '15m Anki flashcards', icon: '🇪🇸', goalId: 'p1', archived: false }],
      habitLog: { h1: { [day(-2)]: true, [day(-1)]: true } },
    }),
    goal_p1: JSON.stringify({
      deadline: day(45), startDay: day(-10),
      measure: { type: 'hours', total: 60, unit: '', weekly: 5 },
      log: {}, notes: [],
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
      const id = 't_' + Math.random().toString(36).slice(2, 7);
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
  await wait(280);

  // 1. Daily Habits strip renders on Today with 2-day streak before ticking today
  ok('Today renders Daily habits card with seeded habit',
    doc.getElementById('view').textContent.includes('15m Anki flashcards') &&
    w.__gcTest.habitStreak('h1') === 2);

  // Ticking habit completes it, bumps streak to 3d, and triggers celebration burst (all done!)
  const pill = doc.querySelector('[data-act="habit-toggle"][data-id="h1"]');
  ok('Habit pill button exists on Today', !!pill);
  if (pill) pill.click();
  await wait(80);
  ok('Toggling habit marks it done, updates streak to 3, and triggers celebration',
    w.__gcTest.habitStreak('h1') === 3 &&
    !!doc.querySelector('[data-act="habit-toggle"][data-id="h1"].on') &&
    !!doc.querySelector('#fx-root .cf-burst'));

  // Add a second habit via Manage modal
  doc.querySelector('[data-act="habits-manage"]').click();
  await wait(40);
  doc.getElementById('hb-title').value = 'Check job boards';
  doc.querySelector('#hb-form button[type="submit"]').click();
  await wait(80);
  doc.querySelector('#modal-root [data-x]').click();
  await wait(40);
  ok('New habit added via Manage modal appears on Today',
    doc.getElementById('view').textContent.includes('Check job boards'));

  // 2. Upgraded Focus Room: Pomodoro presets, offline sound, and mistake-log capture
  const fxBtn = doc.querySelector('[data-act="focus"][data-id="t1"]');
  ok('Focus button present for Today task', !!fxBtn);
  if (fxBtn) fxBtn.click();
  await wait(40);

  // Switch Pomodoro preset to 50 / 10
  doc.querySelector('[data-fx-pre="50-10"]').click();
  await wait(20);
  ok('Pomodoro 50 / 10 preset updates clock to 50:00 and break button to 10m break',
    doc.getElementById('fc-clock').textContent === '50:00' &&
    doc.getElementById('fc-brk-btn').textContent.includes('10m break'));

  // Turn on Soft rain offline ambient sound
  doc.querySelector('[data-fx-snd="rain"]').click();
  await wait(20);
  ok('Focus ambient sound switches cleanly to rain mode',
    w.__gcTest.focusAudioMode() === 'rain' &&
    doc.querySelector('[data-fx-snd="rain"].on') !== null);

  // Type a 1-line mistake note inside Focus Room and click Mark done
  doc.getElementById('fc-note').value = 'Always confuse por vs para in purpose clauses';
  doc.querySelector('[data-fx-done]').click();
  await wait(140);

  ok('Exiting Focus Room stops ambient focus sound automatically',
    w.__gcTest.focusAudioMode() === 'off');

  // 3. Open Spanish B2 goal detail and verify study note saved + inline note form works
  doc.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  doc.querySelector('[data-act="open-goal"][data-id="p1"]').click();
  await wait(60);
  ok('Focus Room study note appears in Goal Detail "What tripped me up" card',
    doc.getElementById('view').textContent.includes('Always confuse por vs para in purpose clauses') &&
    doc.getElementById('view').textContent.includes('Subjunctive drill'));

  // Add another note inline on Goal Detail
  doc.getElementById('gn-text').value = 'Review irregular preterite stems before mock exam';
  doc.querySelector('#gn-form button[type="submit"]').click();
  await wait(80);
  ok('Inline Study Notes form saves and renders second note',
    doc.getElementById('view').textContent.includes('Review irregular preterite stems before mock exam'));

  // Delete one note
  const delNote = doc.querySelector('[data-act="note-del"]');
  if (delNote) delNote.click();
  await wait(80);
  const savedGoal = JSON.parse(store.goal_p1);
  ok('Deleting a study note persists updated notes array (length 1)',
    Array.isArray(savedGoal.notes) && savedGoal.notes.length === 1);

  console.log('\n' + (fail ? fail + ' FAILED' : 'ALL PHASE 10 CHECKS PASSED'));
  process.exit(fail ? 1 : 0);
}

run().catch(e => { console.error(e); process.exit(1); });
