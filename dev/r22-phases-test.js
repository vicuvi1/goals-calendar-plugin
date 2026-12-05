// Round 22: phases on a busy timeline. A sub-goal can end a named phase; the line then shows one coloured band per
// phase, a divider where it ends, and the cards carry its colour. usage: node r22-phases-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Sesiune', theme: {} }, { id: 'p2', title: 'Small', theme: {} }];
const names = ['Atestare PC', 'Atestare Cripto', 'Atestare Etica', 'Atestări terminate', 'Examen Engleza', 'Examen ALGA', 'Examen TP', 'Examen Cripto'];
const ms = names.map((t, i) => ({ id: 'm' + i, title: t, date: day(-6 + i * 7), done: i < 2 ? day(-6 + i * 7) : '' }));
const store = {
  settings: JSON.stringify({ weekStart: 1 }),
  goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: ms, taskMs: {}, measure: { type: 'parts', total: 0, weekly: 0 } }),
  goal_p2: JSON.stringify({ deadline: day(30), startDay: day(-5), milestones: [{ id: 's1', title: 'One', date: day(5) }, { id: 's2', title: 'Two', date: day(15) }], taskMs: {}, measure: { type: 'parts' }, tlStages: { s1: 'Warm-up' } }),
};
const api = {
  getTasks: async () => [], getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async () => {}, addTask: async () => 'x', addProject: async () => 'np', updateProject: async () => {}, startTracking: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)];
  let fail = 0; const ok = (name, cond, got) => { if (!cond) fail++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  got: ' + JSON.stringify(got))); };
  await wait(400); q('[data-tab=goals]').click(); await wait(80); q('.goal-card[data-id=p1]').click(); await wait(150);
  ok('a busy line without phases has no phase bands', !qa('.r22-ph').length && !qa('.r22-div').length);
  const dm = qa('.mt-m[data-id]').find(x => x.dataset.id === 'm3') || qa('.mt-lt[data-id]').find(x => x.dataset.id === 'm3');
  ok('the sub-goal "Atestări terminate" can be opened', !!dm);
  dm.click(); await wait(60);
  const f = q('.pop [data-k=ph]'); ok('its card has "Ends a phase"', !!f && f.value === '');
  f.value = 'Atestări'; q('.pop form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(200);
  const G = JSON.parse(store.goal_p1);
  ok('the phase name is saved with the goal (tlStages)', G.tlStages && G.tlStages.m3 === 'Atestări', G.tlStages);
  const bands = qa('.mt-sg.r22-ph');
  ok('two bands: "Atestări" and the rest after it', bands.length === 2 && /Atestări/.test(bands[0].textContent) && /Then/.test(bands[1].textContent), bands.map(b => b.textContent));
  ok('different colours', bands.length === 2 && bands[0].style.getPropertyValue('--ph') !== bands[1].style.getPropertyValue('--ph'));
  ok('a divider where the phase ends', qa('.r22-div').length === 1);
  const labs = qa('.mt-l.r22-c'); ok('the cards carry their phase colour', labs.length > 0 && labs.every(l => !!l.style.getPropertyValue('--ph')), labs.length);
  ok('the sub-goal that ends the phase is marked', !!q('.mt-l.r22-end') || !!q('.mt-m.r22-end'));
  // clearing the field removes the phase
  const dm2 = qa('.mt-m[data-id]').find(x => x.dataset.id === 'm3') || qa('.mt-lt[data-id]').find(x => x.dataset.id === 'm3'); dm2.click(); await wait(60);
  q('.pop [data-k=ph]').value = ''; q('.pop form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(200);
  ok('clearing it removes the phase', !JSON.parse(store.goal_p1).tlStages && !qa('.r22-ph').length);
  // a goal with 5 sub-goals or fewer keeps the old stage bands
  q('[data-tab=goals]').click(); await wait(80); q('.goal-card[data-id=p2]').click(); await wait(150);
  ok('a small line keeps its stages as before', !qa('.r22-ph').length && /Warm-up/.test(qa('.mt-sgn').map(x => x.textContent).join('|')));
  ok('no errors', !errs.length, errs);
  console.log(fail ? fail + ' FAILED' : 'all ok'); process.exit(fail ? 1 : 0);
})();
