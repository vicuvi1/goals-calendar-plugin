// Checks the goal page and Week tab additions (g1 g2 g3 g4 g6 k1 i1 i2 i4). usage: node goalpage-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [
  T('a', 'Unit 1', { dueDay: day(0), timeSpent: 2 * 3600000, timeSpentOnDay: { [day(0)]: 2 * 3600000 } }),
  T('b', 'Unit 2', { created: 2 }),
  T('c', 'Apply to 3 jobs', { projectId: 'p2', dueDay: day(1) }),
  T('d', 'Old done', { isDone: true, doneOn: Date.now(), dueDay: day(0) }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Să ajung la nivelul B2 în spaniolă', theme: { primary: '#e91e63' }, icon: 'translate' }, { id: 'p2', title: 'Second job', theme: { primary: '#ff9800' } }];
const store = {
  settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1 }),
  goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: [{ id: 'm1', title: 'Primul eseu', date: day(20) }, { id: 'm2', title: 'Recapitulare', date: day(-2), done: day(-3) }], taskMs: { b: 'm1' }, measure: { type: 'hours', total: 100, weekly: 6 }, priority: 2 }),
  goal_p2: JSON.stringify({ deadline: day(30), startDay: day(-2), milestones: [], measure: { type: 'tasks', total: 0, weekly: 3 }, priority: 1 }),
};
const calls = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { calls.push(['update', id, u]); Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async o => { const id = 'n' + tasks.length; const t = T(id, o.title, { projectId: o.projectId, dueDay: o.dueDay || null, timeEstimate: o.timeEstimate || 0 }); if (o.parentId) { t.parentId = o.parentId; tasks.find(x => x.id === o.parentId).subTaskIds.push(id); } tasks.push(t); calls.push(['add', o]); return id; },
  addProject: async o => { const id = 'np' + projects.length; projects.push({ id, title: o.title, theme: { primary: '#607d8b' } }); calls.push(['addProject', o]); return id; },
  updateProject: async (id, u) => { calls.push(['updProj', id, u]); Object.assign(projects.find(p => p.id === id), u); },
  startTracking: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = s => (q(s) ? q(s).textContent.replace(/\s+/g, ' ') : '');
  const ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const G = id => JSON.parse(store['goal_' + id]);
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  await wait(300);
  const openGoal = async id => { q('[data-tab=goals]').click(); await wait(40); q('[data-act=open-goal][data-id=' + id + ']').click(); await wait(60); };
  await openGoal('p1');

  // g1: fields under the title
  ok('g1 priority, category, deadline are in the goal header', !!q('#g-summary #g-pri') && !!q('#g-summary #g-cat') && !!q('#g-summary #g-deadline'));
  ok('g1 they are no longer in Goal settings (start date moved to the header too)', !q('.g-set #g-pri') && !q('.g-set #g-deadline') && !q('.g-set #g-start') && !!q('#g-summary #g-start'));
  const pri = q('#g-pri'); pri.value = '1'; ev(pri, 'change'); await wait(60);
  ok('g1 priority saved', G('p1').priority === 1, store.goal_p1);
  ok('g1 priority select recoloured', q('#g-pri').className.indexOf('p1') >= 0);
  const cat = q('#g-cat'); cat.value = 'Studii'; ev(cat, 'change'); await wait(60);
  ok('g1 category saved', G('p1').category === 'Studii');
  const dl = q('#g-deadline'); dl.value = '0002-01-01'; ev(dl, 'change'); await wait(40);
  ok('g1 half-typed deadline ignored', G('p1').deadline === day(60));
  dl.value = day(70); ev(dl, 'change'); await wait(60);
  ok('g1 deadline saved', G('p1').deadline === day(70));
  // the box shows the nearest open sub-goal first; the final deadline is the smaller second line
  ok('g1 timeline shows the new deadline and the next sub-goal (r7)', /Deadline .* · 70 days/.test(txt('.mt-end.r')) && /in 20 days/.test(txt('.mt-l.next')) && /→/.test(txt('.gq-dt')), txt('.mt-end.r') + ' | ' + txt('.mt-l.next'));
  ok('g1 same field kept after the header redraw', q('#g-deadline') === dl);

  // k1: icon shown next to the title
  ok('k1 goal icon shown', !!q('#g-summary .gh-ic svg'));

  // g3: timeline
  ok('g3 timeline with 2 milestone labels', qa('.mt-l').length === 2 && /Deadline/.test(txt('.mt')), qa('.mt-l').length);
  ok('g3 reached milestone marked done', !!q('.mt-l.done') && !!q('.mt-m.done'));
  ok('g3 today marker', !!q('.mt-today'));
  ok('g3 no <i> in the new parts (smoke2 uses <i> as an html-safety probe)', !q('.mt i, .wm i, .nt i, .gq i'));

  // g4: notes and links
  const nt = q('#g-notes'); nt.value = 'Profesoara: marți 18:00'; ev(nt, 'input'); ev(nt, 'change'); await wait(60);
  ok('g4 notes saved', G('p1').notes === 'Profesoara: marți 18:00', store.goal_p1);
  const addL = async (t, u) => { q('#lk-title').value = t; q('#lk-url').value = u; ev(q('#lk-add'), 'submit'); await wait(60); };
  await addL('Evil', 'javascript:alert(1)');
  ok('g4 javascript: link refused', !(G('p1').links || []).length && /Only web links/.test(txt('.toast')), JSON.stringify(G('p1').links));
  await addL('Data', 'data:text/html,hi');
  ok('g4 data: link refused', !(G('p1').links || []).length);
  await addL('Cervantes', 'https://examenes.cervantes.es/dele');
  await addL('', 'spanishdict.com');
  const ls = G('p1').links;
  ok('g4 two web links saved, bare domain gets https', ls.length === 2 && ls[1].url === 'https://spanishdict.com/', JSON.stringify(ls));
  const a = q('.lk-row a');
  ok('g4 link opens in a new tab safely', a && a.target === '_blank' && /noopener/.test(a.rel) && a.getAttribute('href') === 'https://examenes.cervantes.es/dele');
  ok('g4 safeUrl', w.__gcTest.safeUrl('JAVASCRIPT:alert(1)') === '' && w.__gcTest.safeUrl(' http://x.ro/a ') === 'http://x.ro/a' && w.__gcTest.safeUrl('ftp://x.ro') === '');
  q('[data-act=lk-del]').click(); await wait(60);
  ok('g4 link removed', G('p1').links.length === 1);
  q('.toast button').click(); await wait(60);
  ok('g4 undo brings it back', G('p1').links.length === 2 && G('p1').links[0].title === 'Cervantes');
  store.goal_p1 = JSON.stringify(Object.assign(G('p1'), { links: [{ id: 'x', title: 'bad', url: 'javascript:alert(1)' }, { id: 'y', title: 'ok', url: 'https://a.ro' }] }));
  await w.__gcTest.reload(); // reload does not reread goals, so check the normaliser through a fresh load below

  // i4: days worked
  ok('i4 month grid has today shaded', !!q('.wm-c.now') && !q('.wm-c.now.l0') && /2h/.test(txt('.wm')), txt('.wm'));
  q('[data-act=wm-prev]').click(); await wait(40);
  ok('i4 previous month', /No time tracked/.test(txt('.wm')) && !q('.wm-c.now'));

  // g2: move between weeks
  ok('g2 drop targets on weeks and backlog', qa('.pl-plan .pl-wk[data-wk]').length >= 3 && !!q('.pl-wk[data-wk=none]'));
  const ws = w.eval('1'); // keep linter quiet
  const nextWk = (() => { const x = new Date(d); const off = (x.getDay() - 1 + 7) % 7; x.setDate(x.getDate() - off + 14); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); })();
  const offToday = (d.getDay() - 1 + 7) % 7;
  await w.__gcTest.moveToWeek('a', nextWk); await wait(80);
  ok('g2 dropped task keeps its weekday two weeks later', tasks.find(t => t.id === 'a').dueDay === day(14), tasks.find(t => t.id === 'a').dueDay + ' vs ' + day(14) + ' ' + ws + offToday);
  await w.__gcTest.moveToWeek('b', nextWk); await wait(80);
  ok('g2 task without a day goes to the first day of the week', tasks.find(t => t.id === 'b').dueDay === nextWk);
  await w.__gcTest.moveToWeek('b', 'none'); await wait(80);
  ok('g2 backlog drop takes the day away', tasks.find(t => t.id === 'b').dueDay === null);
  q('.toast button').click(); await wait(80);
  ok('g2 undo', tasks.find(t => t.id === 'b').dueDay === nextWk);

  // k1: colour and icon dialog
  q('[data-act=goal-look]').click(); await wait(40);
  q('.modal .sw[data-c="#2196f3"]').click(); q('.modal .ci-b[data-i=school]').click(); q('.modal [data-ok]').click(); await wait(80);
  const up = calls.filter(c => c[0] === 'updProj' && c[1] === 'p1').pop();
  ok('k1 colour and icon sent to the app', up && up[2].theme.primary === '#2196f3' && up[2].icon === 'school', JSON.stringify(up));
  ok('k1 page uses the new colour', /#2196f3/.test(q('.g-hero').getAttribute('style')));

  // g6: copy
  const nBefore = projects.length;
  q('#g-summary [data-act=goal-copy]').click(); await wait(40);
  ok('g6 dialog prefilled with "(copy)"', q('#cp-title').value === 'Să ajung la nivelul B2 în spaniolă (copy)' && !!q('#cp-shift') && !!q('#cp-tasks'));
  ev(q('#cp'), 'submit'); await wait(400);
  const np = projects[nBefore];
  ok('g6 new project created', projects.length === nBefore + 1 && np.title === 'Să ajung la nivelul B2 în spaniolă (copy)');
  ok('g6 colour and icon copied', np.theme.primary === '#2196f3' && np.icon === 'school', JSON.stringify(np));
  const cg = G(np.id);
  ok('g6 settings copied', cg.measure.type === 'hours' && cg.measure.total === 100 && cg.priority === 1 && cg.category === 'Studii' && cg.notes === 'Profesoara: marți 18:00' && cg.links.length === 2, store['goal_' + np.id]);
  ok('g6 dates shifted by 10 days, start today', cg.startDay === day(0) && cg.deadline === day(80) && cg.milestones[0].date === day(30) && !cg.milestones.some(m => m.done));
  const ct = tasks.filter(t => t.projectId === np.id);
  ok('g6 open tasks copied without days or time', ct.length === 2 && ct.every(t => !t.dueDay && !t.timeSpent) && ct.some(t => t.title === 'Unit 2' && t.timeEstimate === 3600000), JSON.stringify(ct));
  const u2 = ct.find(t => t.title === 'Unit 2');
  ok('g6 milestone link kept', cg.taskMs[u2.id] === cg.milestones.find(m => m.title === 'Primul eseu').id, JSON.stringify(cg.taskMs));
  ok('g6 copy page is open', /\(copy\)/.test(txt('#g-summary h2')));

  // links stored with a bad URL are dropped on load
  const dom2 = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w2) { w2.PluginAPI = api; w2.scrollTo = () => {}; } });
  await wait(300); dom2.window.document.querySelector('[data-tab=goals]').click(); await wait(40); dom2.window.document.querySelector('[data-act=open-goal][data-id=p1]').click(); await wait(60);
  const hrefs = [...dom2.window.document.querySelectorAll('.lk-row a')].map(x => x.getAttribute('href'));
  ok('g4 stored javascript: link not shown after load', hrefs.length === 1 && hrefs[0] === 'https://a.ro/', JSON.stringify(hrefs));

  // i1 + i2: Week tab
  q('[data-tab=review]').click(); await wait(60);
  const rep = txt('.wr');
  ok('i1 report card with total and best day', /Your week so far/.test(rep) && /best day/.test(rep), rep.slice(0, 200));
  ok('i1 one row per active goal', qa('.wr-row').length === 3, qa('.wr-row').length);
  ok('i1 weekly target per goal', /\/ 6 h/.test(rep) && /\/ 3 tasks/.test(rep), rep);
  ok('i1 one suggestion', qa('.wr-sug').length === 1 && /furthest behind|needs about|reached|Keep going|Nothing/.test(txt('.wr-sug')), txt('.wr-sug'));
  ok('i2 chart has a bar per goal with time', qa('.tc-row').length >= 1 && /h/.test(txt('.tc-v')));
  q('[data-act=tc-range][data-r=month]').click(); await wait(40);
  ok('i2 month toggle', /in \w+/.test(txt('.tc')) && q('[data-act=tc-range][data-r=month]').className === 'btn-primary', txt('.tc'));
  ok('no script errors', !errs.length, JSON.stringify(errs));
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
