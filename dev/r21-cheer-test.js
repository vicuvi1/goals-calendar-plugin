// Round 21: celebrations when a task, a sub-goal or a goal is done (sound, confetti, a line), and the setting. usage: node r21-cheer-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1, dueDay: day(0) }, o);
const tasks = [T('a', 'One'), T('b', 'Two', { isDone: true, doneOn: Date.now() - 86400000 }), T('c', 'Three'), T('d', 'Four')];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Exams', theme: {} }];
const mk = cheer => ({
  settings: JSON.stringify(Object.assign({ weekStart: 1 }, cheer ? { cheer } : {})),
  goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: [{ id: 'm1', title: 'Atestare', date: day(5) }, { id: 'm2', title: 'Examen', date: day(20) }], taskMs: {}, measure: { type: 'hours', total: 0, weekly: 0 } }),
});
async function boot(cheer, measure) {
  const store = mk(cheer); if (measure) { const g = JSON.parse(store.goal_p1); g.measure = measure; g.milestones = []; store.goal_p1 = JSON.stringify(g); }
  const list = tasks.map(t => ({ ...t })); let notes = 0;
  const api = {
    getTasks: async () => list.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, u) => { Object.assign(list.find(t => t.id === id), u); }, addTask: async () => 'x', addProject: async () => 'np', updateProject: async () => {},
    startTracking: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
  };
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.PluginAPI = api; w.scrollTo = () => {};
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    const node = () => ({ connect() {}, gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} } });
    w.AudioContext = function () { this.currentTime = 0; this.state = 'running'; this.destination = {}; this.createGain = node; this.createOscillator = () => Object.assign(node(), { type: '', frequency: { value: 0 }, start() { notes++; }, stop() {} }); };
  } });
  const w = dom.window; const errs = []; w.addEventListener('error', e => errs.push(e.message));
  await new Promise(r => setTimeout(r, 400));
  return { w, doc: w.document, store, notes: () => notes, errs };
}
(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let fail = 0; const ok = (name, cond, got) => { if (!cond) fail++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  got: ' + JSON.stringify(got))); };
  const txt = (doc, s) => { const e = doc.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ') : ''; };
  // sub-goal and goal, with sound
  let A = await boot('');
  A.doc.querySelector('[data-tab=goals]').click(); await wait(80); A.doc.querySelector('.goal-card[data-id=p1]').click(); await wait(150);
  A.doc.querySelector('[data-act=ms-done][data-id=m1]').click(); await wait(150);
  ok('a sub-goal done plays a chime', A.notes() >= 4, A.notes());
  ok('and says where the goal stands', /Sub-goal done: "Atestare"\. .+ The goal is at \d+%/.test(txt(A.doc, '.toast')), txt(A.doc, '.toast'));
  const n0 = A.notes(); A.doc.querySelector('[data-act=goal-done]').click(); await wait(200);
  ok('a goal done plays the fanfare', A.notes() - n0 >= 8, A.notes() - n0);
  ok('the finish card opens with "Goal completed!" and a line', /Goal completed!/.test(txt(A.doc, '.r21-hero')) && A.w.__gcTest.r21.pick.some(l => txt(A.doc, '.r21-hero').indexOf(l) >= 0), txt(A.doc, '.r21-hero'));
  ok('no errors', !A.errs.length, A.errs);
  // a task that takes a tasks goal past 50%
  A = await boot('', { type: 'tasks', total: 0, weekly: 0 });
  A.doc.querySelector('[data-tab=goals]').click(); await wait(80); A.doc.querySelector('.goal-card[data-id=p1]').click(); await wait(150);
  const btn = A.doc.querySelector('input[data-done=a]');
  ok('the goal page has a done box for the task', !!btn);
  if (btn) { btn.checked = true; btn.dispatchEvent(new A.w.Event('change', { bubbles: true })); await wait(900); }
  ok('passing 50% says "Halfway there" in the Done message', /Done: "One"\..*Halfway there on "Exams"/.test(txt(A.doc, '.toast')), txt(A.doc, '.toast'));
  ok('...with a sound', A.notes() >= 3, A.notes());
  // the setting: off = no sound and the plain finish card
  A = await boot('off');
  A.doc.querySelector('[data-tab=goals]').click(); await wait(80); A.doc.querySelector('.goal-card[data-id=p1]').click(); await wait(150);
  A.doc.querySelector('[data-act=goal-done]').click(); await wait(200);
  ok('off: no sound', A.notes() === 0, A.notes());
  ok('off: the plain finish card', !A.doc.querySelector('.r21-hero') && /Goal completed/.test(txt(A.doc, '.r11g-fin')));
  // animation only: no sound
  A = await boot('quiet');
  A.doc.querySelector('[data-tab=goals]').click(); await wait(80); A.doc.querySelector('.goal-card[data-id=p1]').click(); await wait(150);
  A.doc.querySelector('[data-act=goal-done]').click(); await wait(200);
  ok('animation only: no sound, the hero still shows', A.notes() === 0 && !!A.doc.querySelector('.r21-hero'), A.notes());
  // the setting is in Settings and saves
  A = await boot('');
  A.doc.querySelector('[data-tab=settings]').click(); await wait(100);
  const sel = A.doc.getElementById('set-cheer'); ok('Settings has Celebrations', !!sel && sel.value === 'sound');
  if (sel) { sel.value = 'quiet'; A.doc.querySelector('[data-act=save-settings]').click(); await wait(150); }
  ok('and it saves', JSON.parse(A.store.settings).cheer === 'quiet', A.store.settings);
  console.log(fail ? fail + ' FAILED' : 'all ok'); process.exit(fail ? 1 : 0);
})();
