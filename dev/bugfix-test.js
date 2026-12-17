// Regression tests for the 2.13.1 bug fixes: node dev/bugfix-test.js   (needs jsdom, like smoke2.js)
const { JSDOM } = require('jsdom'); const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const d0 = new Date(); const day = n => { const x = new Date(d0); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const dow = s => { const p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).getDay(); };
let nT = 0; const T = (title, o) => Object.assign({ id: 't' + (++nT), title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: nT }, o || {});
const tasks = [T('One'), T('Two'), T('Three'), T('Four'), T('Five'), T('Six')];
const projects = [{ id: 'p1', title: 'Goal', theme: { primary: '#3f51b5' } }];
const store = {
  settings: JSON.stringify({ dailyLimitMin: 60, weekendLimitMin: 0, weekStart: 1 }),
  goal_p1: JSON.stringify({ deadline: day(13), startDay: day(-3), milestones: [{ id: 'm1', title: 'Check', date: day(5) }], measure: { type: 'tasks' } }),
};
const hooks = {}, calls = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })),
  getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { calls.push([id, u]); Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async o => { const t = T(o.title, { projectId: o.projectId, dueDay: o.dueDay, timeEstimate: o.timeEstimate }); tasks.push(t); return t.id; },
  addProject: async o => { const id = 'p' + (projects.length + 1); projects.push({ id, title: o.title, theme: {} }); return id; }, updateProject: async () => {},
  registerHook: (n, fn) => { hooks[n] = fn; return Promise.resolve(); }, Hooks: {},
};
let bad = 0; const ok = (name, cond, extra) => { if (!cond) bad++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms));
  const click = s => { const el = typeof s === 'string' ? doc.querySelector(s) : s; if (!el) throw new Error('missing ' + s); el.click(); };
  await wait(300);
  click('[data-tab=goals]'); await wait(30); click('.goal-card'); await wait(30);

  // days with limit 0 stay free, even when the plan does not fit
  click('#g-summary [data-act=plan-goal]'); await wait(60); click('.modal [data-ok]'); await wait(300);
  const planned = calls.filter(c => c[1].dueDay).map(c => c[1].dueDay);
  ok('plan never uses a day with limit 0', planned.length === 6 && planned.every(d => dow(d) !== 0 && dow(d) !== 6), planned.join(' '));

  // pasted list keeps numbers that belong to the title
  click('[data-act=bulk]'); await wait(60); doc.getElementById('bk').value = '10 pushups 15m\n2. Mock exam 2h\n- Vocab\n3) Essay\n2024 past paper'; doc.getElementById('bk-plan').checked = false; click('.modal [data-ok]'); await wait(300);
  const titles = tasks.slice(6).map(t => t.title);
  ok('pasted list titles', JSON.stringify(titles) === JSON.stringify(['10 pushups', 'Mock exam', 'Vocab', 'Essay', '2024 past paper']), JSON.stringify(titles));

  // undo still works after the app reloaded the stored data in the background
  click('.ms [data-act=ms-done]'); await wait(60);
  ok('checkpoint ticked', /"done":"/.test(store.goal_p1));
  hooks.persistedDataChanged(); await wait(900);
  click('.toast button'); await wait(120);
  ok('undo after a background reload', !/"done":"/.test(store.goal_p1));

  // a background reload that fails must not block saving, and is tried again
  const realLoad = api.loadSyncedData; api.loadSyncedData = async () => { throw new Error('offline'); };
  hooks.persistedDataChanged(); await wait(900); api.loadSyncedData = realLoad;
  click('.ms [data-act=ms-done]'); await wait(80);
  ok('saving works after a failed background reload', /"done":"/.test(store.goal_p1), doc.querySelector('.toast').textContent);

  // impossible dates from an AI plan are dropped
  click('[data-act=back]'); await wait(30); click('[data-act=ai-goal]'); await wait(60);
  doc.getElementById('ai-in').value = JSON.stringify({ title: 'X', deadline: '2027-02-31', measure: { type: 'tasks' }, milestones: [], tasks: [] });
  click('.modal [data-check]'); await wait(30);
  ok('31 February is not a deadline', /none given/.test(doc.getElementById('ai-prev').textContent));
  doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  // reminders: a subtask follows its parent's goal and day
  const src = fs.readFileSync(path.join(__dirname, '..', 'plugin.js'), 'utf8'), mod = { exports: {} };
  new Function('PluginAPI', 'module', 'localStorage', src)({ registerHeaderButton() {}, registerMenuEntry() {} }, mod, { getItem() { return null; }, setItem() {} });
  const set = { reminders: { on: true, morning: '09:00', evening: '20:00' }, lastReviewDay: '2026-11-25' }, at = new Date(2026, 10, 26, 9, 5);
  const fam = [{ id: 'P', title: 'Parent', projectId: 'g', dueDay: '2026-11-26', subTaskIds: ['S'] }, { id: 'S', title: 'Sub', parentId: 'P', projectId: null }];
  ok('subtask of a parked goal is ignored', mod.exports.decide(at, set, fam, { g: 1 }).length === 0);
  const r = mod.exports.decide(at, set, fam, {});
  ok('subtask counts on its parent\'s day', r.length === 1 && /1 task planned/.test(r[0].title) && /Sub/.test(r[0].body), JSON.stringify(r));
  console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('TEST FAIL', e); process.exit(1); });
