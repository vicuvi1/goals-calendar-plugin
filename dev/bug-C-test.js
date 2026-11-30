// Bug hunt C: regression tests (planner / AI planning, settings, data safety, render hot paths). usage: node bug-C-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000;
const XS = s => s + ' "\'><img src=x onerror=alert(1)><b class=xssb>' + s + '</b>';
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
process.on('uncaughtException', e => { fail++; console.log('FAIL uncaught error: ' + e.message); });

// boots the plugin with the given data; returns helpers
async function boot(o) {
  const tasks = o.tasks || [], projects = o.projects || [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }], store = o.store || {};
  const saves = [];
  const api = {
    getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] == null ? null : store[k], persistDataSynced: async (s, k) => { if (o.slowSave) await wait(o.slowSave); saves.push(k); store[k] = s; },
    updateTask: async (id, u) => { const t = tasks.find(t => t.id === id); if (t) Object.assign(t, u); },
    addTask: async x => { const id = 'n' + tasks.length; tasks.push(T(id, x.title, { projectId: x.projectId, parentId: x.parentId, dueDay: x.dueDay || null, timeEstimate: x.timeEstimate || 0 })); return id; },
    addProject: async x => { const id = 'np' + projects.length; projects.push({ id, title: x.title, theme: {} }); return id; }, updateProject: async () => {},
    startTracking: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
  };
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; if (o.before) o.before(w); } });
  const w = dom.window, doc = w.document, errs = [];
  w.addEventListener('error', e => errs.push(e.message)); w.addEventListener('unhandledrejection', e => errs.push(String(e.reason && e.reason.message || e.reason)));
  await wait(o.waitMs || 350);
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)];
  const tab = async t => { (q('.tabs [data-tab=' + t + ']') || q('[data-tab=' + t + ']')).click(); await wait(30); };
  const xss = () => doc.querySelector('[onerror],.xssb,img[src="x"]');
  return { w, doc, q, qa, tab, xss, errs, store, saves, tasks, projects, api };
}

(async () => {
  // ---------- 1. Week page: the unit of a counted goal is escaped in the "furthest behind" suggestion ----------
  {
    const B = await boot({
      tasks: [T('a', 'x', { projectId: 'p2', dueDay: day(0) })],
      projects: [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p2', title: 'Reading', theme: {} }],
      store: { settings: JSON.stringify({ weekStart: 1 }), goal_p2: JSON.stringify({ ongoing: true, startDay: day(-10), milestones: [], measure: { type: 'count', total: 0, weekly: 3, unit: XS('pages') } }) },
    });
    await B.tab('review');
    const bad = B.xss();
    ok('week page: a goal unit with HTML is shown as text, not as markup', !bad, bad && bad.parentElement.outerHTML.slice(0, 160));
    ok('week page: the unit text is still there', /pages "'><img/.test(B.q('#view').textContent));
  }

  // ---------- 2. junk saved values: a goal deadline / start that is not a day, a settings "last review" that is not a day ----------
  {
    const B = await boot({
      tasks: [T('a', 'A', { projectId: 'p2', dueDay: day(0) })],
      projects: [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p2', title: 'Junk goal', theme: {} }, { id: 'p3', title: 'Array goal', theme: {} }],
      store: { settings: JSON.stringify({ weekStart: 1, lastReviewDay: 5, lastCloseDay: { x: 1 } }), goal_p2: JSON.stringify({ deadline: 20251231, startDay: 'soon', why: 7, measure: 'hours', milestones: [] }), goal_p3: '[1,2]' },
    });
    const pages = [];
    for (const t of ['today', 'goals', 'calendar', 'year', 'review', 'progress', 'planner', 'settings']) { await B.tab(t); if (!B.q('#view').innerHTML.trim() || /state error/.test(B.q('#view').innerHTML)) pages.push(t); }
    B.q('[data-tab=goals]').click(); await wait(30); const c = B.q('[data-act=open-goal][data-id=p2]'); if (c) { c.click(); await wait(60); }
    ok('junk deadline / start / last review: no errors on any page', !B.errs.length && !pages.length, B.errs.slice(0, 2).join(' | ') + ' ' + pages.join());
    ok('junk deadline: the goal page opens (no deadline)', !!B.q('#view .v-goals, #view') && /No deadline|No final deadline/i.test(B.q('#view').textContent));
  }

  // ---------- 3. Planner: a draft (or link) for a goal that was deleted since does not write a goal_<deleted id> key ----------
  {
    const B = await boot({
      tasks: [T('a', 'A', { dueDay: day(0) })],
      projects: [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish', theme: {} }],
      store: { settings: JSON.stringify({ weekStart: 1 }), goal_p1: JSON.stringify({ deadline: day(60), milestones: [{ id: 'm1', title: 'Chapters 1-5 read', date: day(20) }] }) },
    });
    B.api.deleteTask = async () => {};
    const R8 = B.w.__gcTest.r8;
    R8.dialog({ kind: 'next-2-weeks', pid: 'gone', text: R8.example('next-2-weeks') }); await wait(60);
    ok('deleted goal: the dialog asks where the plan goes', /Where should it go/.test(B.q('#modal-root').textContent));
    const add = B.q('#modal-root [data-r8=add]'); if (add && !add.disabled) { add.click(); await wait(400); }
    ok('deleted goal: no goal_gone key is written', !('goal_gone' in B.store), Object.keys(B.store).join());
  }

  // ---------- 4. quick edits: the app fires persistedDataChanged after every save, so a full reload runs 0.5 s later;
  //            an edit made while it reads was refused ("Not saved ...") and lost ----------
  {
    const hooks = {}; let slow = 0;
    const B = await boot({
      projects: [{ id: 'p1', title: 'G', theme: {} }],
      store: { settings: JSON.stringify({ weekStart: 1 }), goal_p1: JSON.stringify({ deadline: day(60), milestones: [{ id: 'm1', title: 'One', date: day(5) }, { id: 'm2', title: 'Two', date: day(9) }, { id: 'm3', title: 'Three', date: day(19) }] }) },
      before(w) {
        const api = w.PluginAPI, ld = api.loadSyncedData, ps = api.persistDataSynced;
        api.registerHook = (n, f) => { (hooks[n] = hooks[n] || []).push(f); return Promise.resolve(); };
        api.loadSyncedData = async k => { if (slow) await wait(slow); return ld(k); };
        api.persistDataSynced = async (s, k) => { await ps(s, k); setTimeout(() => (hooks.persistedDataChanged || []).forEach(f => f()), 5); };
      },
    });
    await B.tab('goals'); B.q('[data-act=open-goal][data-id=p1]').click(); await wait(60);
    slow = 80; const toasts = [];
    const mark = async id => { B.q('[data-act=ms-done][data-id=' + id + ']').click(); await wait(10); toasts.push(B.q('#toast-root').textContent); };
    await mark('m1'); await wait(620); await mark('m2'); await wait(400); await mark('m3'); await wait(1500);
    const g = JSON.parse(B.store.goal_p1);
    ok('quick edits during the reload after a save: all three sub-goals saved as done', g.milestones.every(m => m.done), g.milestones.map(m => m.id + ':' + !!m.done).join());
    ok('quick edits: no "Not saved" message', !toasts.some(t => /Not saved/.test(t)), toasts.join(' | '));
    // a broken copy from sync still turns saves off, so nothing is written over it
    B.store.settings = '{"broken'; (hooks.persistedDataChanged || []).forEach(f => f()); await wait(900);
    B.saves.length = 0; await mark('m1'); await wait(100);
    ok('a broken synced copy still stops saving (no write over it)', !B.saves.length && B.store.settings === '{"broken', B.saves.join());
  }

  // ---------- 5. "pick one way back" (a goal behind): the unit of a counted goal is escaped in "Give it more time" ----------
  {
    const log = {}; for (let i = 1; i <= 20; i++) log[day(-i)] = 1;
    const B = await boot({
      projects: [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p2', title: 'Reading', theme: {} }],
      store: { settings: JSON.stringify({ weekStart: 1 }), goal_p2: JSON.stringify({ deadline: day(10), startDay: day(-30), milestones: [], measure: { type: 'count', total: 200, weekly: 0, unit: XS('pages') }, log }) },
    });
    const opts = B.w.__gcTest.recoverOptions('p2');
    await B.tab('goals'); B.q('[data-act=open-goal][data-id=p2]').click(); await wait(80);
    const shown = !!B.q('.r6-behind');
    const bad = B.xss();
    ok('way back: the "more time" option is offered and shown', opts.some(o => o.k === 'deadline') && shown, JSON.stringify(opts.map(o => o.k)) + ' shown=' + shown);
    ok('way back: the unit with HTML is text, not markup', !bad, bad && bad.parentElement.outerHTML.slice(0, 200));
  }

  console.log(fail ? fail + ' FAILED' : 'all passed');
  process.exit(fail ? 1 : 0);
})();
