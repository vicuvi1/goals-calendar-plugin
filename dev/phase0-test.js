// Phase 0 tests: backup/restore, Markdown summary, diagnostics, and hardened API error paths.
// usage: node dev/phase0-test.js [index.html]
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

const T = (id, title, o = {}) => Object.assign({
  id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1,
}, o);

const tasks = [
  T('t1', 'Grammar unit 1', { dueDay: day(0) }),
  T('t2', 'Done task', { isDone: true, doneOn: Date.now() }),
];
const projects = [
  { id: 'INBOX_PROJECT', title: 'Inbox', theme: {} },
  { id: 'p1', title: 'Reach B2 Spanish', theme: { primary: '#e91e63' } },
];
const store = {
  settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 120, weekStart: 1 }),
  goal_p1: JSON.stringify({
    deadline: day(60), startDay: day(-10), why: 'Live and work in Spain',
    milestones: [{ id: 'm1', title: 'B1 review', date: day(15) }],
    measure: { type: 'hours', total: 100, unit: '', weekly: 8 }, priority: 1, category: 'Study',
  }),
  goal_deleted_proj: JSON.stringify({ deadline: day(10) }),
};

let failRepeat = false;
const calls = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })),
  getArchivedTasks: async () => [],
  getAllProjects: async () => projects.map(p => ({ ...p })),
  getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null,
  persistDataSynced: async (s, k) => { calls.push(['persist', k]); store[k] = s; },
  listSyncedDataKeys: async prefix => Object.keys(store).filter(k => !prefix || k.startsWith(prefix)),
  updateTask: async (id, u) => { Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async o => { const id = 'n' + tasks.length; tasks.push(T(id, o.title, { projectId: o.projectId, dueDay: o.dueDay, timeEstimate: o.timeEstimate })); return id; },
  addProject: async o => ({ id: 'p' + projects.length, _created: projects.push({ id: 'p' + projects.length, title: o.title, theme: {} }) }),
  updateProject: async () => {},
  addTaskRepeatCfg: async () => { if (failRepeat) throw new Error('repeat rejected'); return 'rc1'; },
  startTracking: async id => { calls.push(['track', id]); },
  notify: async c => { calls.push(['notify', c.title]); },
  registerHook: () => Promise.resolve(),
  Hooks: {},
};

(async () => {
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; },
  });
  const w = dom.window, doc = w.document;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const errs = [];
  w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s);
  const ev = (el, t) => el.dispatchEvent(new w.Event(t, { bubbles: true, cancelable: true }));
  let fail = 0;
  const ok = (name, cond, extra) => {
    if (!cond) fail++;
    console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
  };

  await wait(300);

  // 1. Settings -> Backup export
  q('[data-tab=settings]').click(); await wait(40);
  ok('Settings has backup & diagnostics buttons', !!q('[data-act=backup-export]') && !!q('[data-act=backup-restore]') && !!q('[data-act=md-export]') && !!q('[data-act=diagnostics]'));
  q('[data-act=backup-export]').click(); await wait(60);
  const backupText = q('#bk-out') ? q('#bk-out').value : '';
  let parsedBk = null;
  try { parsedBk = JSON.parse(backupText); } catch (e) { /* ignore */ }
  ok('Backup JSON is valid with schema, settings, goals and projectNames',
    parsedBk && parsedBk.schema === 'goals-calendar-backup-v1' && parsedBk.settings.dailyLimitMin === 180 && parsedBk.goals.p1 && parsedBk.projectNames.p1 === 'Reach B2 Spanish');
  q('.modal [data-x]').click(); await wait(30);

  // 2. Restore backup (rejects bad JSON, matches by title fallback, restores values)
  q('[data-act=backup-restore]').click(); await wait(60);
  q('#rs-in').value = '{ broken json'; ev(q('#rs-in'), 'input');
  q('.modal [data-check]').click(); await wait(40);
  ok('Invalid backup JSON shows clear error', /not valid JSON/.test(q('#rs-prev').textContent));

  const modBk = JSON.parse(backupText);
  modBk.settings.dailyLimitMin = 240;
  // Simulate a renamed/recreated project id matched by project title
  modBk.goals = { old_pid_99: Object.assign({}, modBk.goals.p1, { why: 'Restored by title' }), ghost_id: { deadline: day(5) } };
  modBk.projectNames = { old_pid_99: 'Reach B2 Spanish', ghost_id: 'Nonexistent Project' };
  q('#rs-in').value = JSON.stringify(modBk); ev(q('#rs-in'), 'input');
  q('.modal [data-check]').click(); await wait(40);
  ok('Backup preview matches project by title and warns on unmatched',
    /Backup valid/.test(q('#rs-prev').textContent) && /Reach B2 Spanish/.test(q('#rs-prev').textContent) && /Nonexistent Project/.test(q('#rs-prev').textContent));
  q('.modal [data-check]').click(); await wait(60); // opens confirmBox
  q('.modal [data-y]').click(); await wait(120);
  ok('Backup restored settings and matched goal',
    JSON.parse(store.settings).dailyLimitMin === 240 && JSON.parse(store.goal_p1).why === 'Restored by title');

  // 3. Markdown summary export
  q('[data-act=md-export]').click(); await wait(60);
  const md = q('#md-out') ? q('#md-out').value : '';
  ok('Markdown summary lists goal, why, deadline and milestone',
    /# Goals & Calendar Summary/.test(md) && /Reach B2 Spanish/.test(md) && /Restored by title/.test(md) && /B1 review/.test(md));
  q('.modal [data-x]').click(); await wait(30);

  // 4. Diagnostics dialog
  q('[data-act=diagnostics]').click(); await wait(80);
  const dgText = q('.modal') ? q('.modal').textContent : '';
  ok('Diagnostics shows version, capabilities and unused keys count',
    /v2\./.test(dgText) && /addProject/.test(dgText) && /Unused keys/.test(dgText) && /1/.test(dgText));
  q('.modal [data-x]').click(); await wait(30);

  // 5. Hardened addProject handling when API returns an object { id }
  q('[data-tab=goals]').click(); await wait(40);
  q('[data-act=new-goal]').click(); await wait(60);
  q('#ng-title').value = 'Object ID Goal';
  ev(q('#ng'), 'submit'); await wait(150);
  ok('addProject works even if host returns { id } object', !!store.goal_p2);

  // 6. Hardened repeatDialog error reporting when addTaskRepeatCfg rejects
  failRepeat = true;
  q('[data-act=repeat]').click(); await wait(60);
  q('#rp-title').value = 'Test Repeat';
  ev(q('#rp'), 'submit'); await wait(150);
  ok('repeatDialog explains clearly if task created but repeat failed',
    /repeating failed/.test((q('.toast') || {}).textContent || ''));

  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
