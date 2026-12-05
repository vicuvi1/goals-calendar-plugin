// Checks the "Get back on course" numbers on a goal with a known history: node dev/recover-test.js
// Goal: 100 hours, started 28 days ago, deadline in 28 days, 1 hour recorded on each of the last 28 days.
// So: 28 h done, 72 h left, real pace 7 h per week.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const perDay = {}; for (let i = 0; i < 28; i++) perDay[day(-i)] = 3600000;
const tasks = [{ id: 't1', title: 'Study', projectId: 'g', isDone: false, timeEstimate: 0, timeSpent: 28 * 3600000, timeSpentOnDay: perDay, tagIds: [], subTaskIds: [], created: 1 }];
const store = { settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1 }),
  goal_g: JSON.stringify({ deadline: day(28), startDay: day(-27), measure: { type: 'hours', total: 100, unit: '', weekly: 0 }, milestones: [], taskMs: {}, log: {} }) };
const api = { getTasks: async () => tasks, getArchivedTasks: async () => [], getAllProjects: async () => [{ id: 'g', title: 'Spanish', theme: {} }], getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; }, updateTask: async () => {}, addTask: async () => 'x', registerHook: () => Promise.resolve(), Hooks: {} };
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  await new Promise(r => setTimeout(r, 300));
  const o = dom.window.__gcTest.recoverOptions('g'); let fail = 0;
  const ok = (name, cond, got) => { if (!cond) fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  got: ' + JSON.stringify(got))); };
  const by = k => o.find(x => x.k === k);
  // 72 h left at 1 h per day = 72 days from today
  ok('more time: deadline moves to 72 days from now', by('deadline') && by('deadline').value === day(72), by('deadline'));
  // 28 h done + 28 more days at 1 h per day = 56 h by the deadline
  ok('smaller goal: target becomes 56 hours', by('target') && by('target').value === 56, by('target'));
  // 72 h over the 29 days that are left (today included) = 17.4 h per week
  ok('more work: about 17.4 hours per week', by('weekly') && Math.abs(by('weekly').value - 17.4) < 0.11, by('weekly'));
  ok('more work: flagged as unrealistic (limit allows 21 h a week, so NOT flagged)', by('weekly') && !/not realistic/.test(by('weekly').text), by('weekly'));
  // apply option 1 through the dialog and check the forecast turns positive
  const doc = dom.window.document; doc.querySelector('[data-tab=goals]').click(); await new Promise(r => setTimeout(r, 60));
  const btn = doc.querySelector('[data-act=recover]'); ok('button shown on an off-course goal', !!btn);
  btn.click(); await new Promise(r => setTimeout(r, 60));
  ok('dialog lists three options', doc.querySelectorAll('.modal .rc').length === 3, doc.querySelectorAll('.modal .rc').length);
  doc.querySelector('.modal [data-rc="0"]').click(); await new Promise(r => setTimeout(r, 200));
  ok('deadline saved', JSON.parse(store.goal_g).deadline === day(72), JSON.parse(store.goal_g).deadline);
  // round 6: a card shows only its most important line, so "On course" may give way to another note (e.g. nothing planned); what matters is that it is no longer off course
  { const card = doc.querySelector('.goal-card[data-id=g]') || doc.body, fh = doc.querySelector('.fc-h');
    ok('goal is on course afterwards', !/Off course/.test(card.textContent) && (!fh || /On course/.test(fh.textContent)), fh ? fh.textContent : card.textContent.slice(0, 200)); }
  ok('button gone once on course', !doc.querySelector('[data-act=recover]'));
  doc.querySelector('.toast button').click(); await new Promise(r => setTimeout(r, 200));
  ok('undo restores the old deadline', JSON.parse(store.goal_g).deadline === day(28), JSON.parse(store.goal_g).deadline);
  console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
