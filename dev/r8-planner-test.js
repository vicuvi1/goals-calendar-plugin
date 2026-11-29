// Round 8 Part P: the Planner page (tab=planner), the home of AI planning: what needs planning, start a plan, the paste box
// (kind and goal found from the answer), drafts in progress (this device only), history of all AI imports with Undo,
// planning settings (about me, quick/deep, favourite AI, spare time %), help; and the calm count for the app's sidebar.
// usage: node r8-planner-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
let tasks = [T('a', 'Old overdue grammar', { dueDay: day(-3), timeEstimate: 30 * 60000 }), T('b', 'Algebra notes', { projectId: 'p2', dueDay: day(20) })];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B2', theme: {} }, { id: 'p2', title: 'Maths AM', theme: {} }];
const store = {
  settings: JSON.stringify({ dayLimits: [60, 120, 120, 120, 120, 120, 60], weekStart: 1 }),
  goal_p1: JSON.stringify({ deadline: day(30), startDay: day(-60), milestones: [], measure: { type: 'hours', total: 60, weekly: 5 } }),
  goal_p2: JSON.stringify({ deadline: day(80), startDay: day(-5), category: 'Study', milestones: [{ id: 'm1', title: 'Atestare AM', date: day(10), hours: 8 }, { id: 'm2', title: 'Final exam', date: day(70) }], measure: { type: 'hours', total: 40, weekly: 4 } }),
};
let n = 0; const deleted = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  addProject: async p => { const id = 'np' + (++n); projects.push({ id, title: p.title, theme: {} }); return id; }, updateProject: async () => {},
  addTask: async t => { const id = 'nt' + (++n); tasks.push(T(id, t.title, { projectId: t.projectId, timeEstimate: t.timeEstimate, dueDay: t.dueDay })); return id; },
  deleteTask: async id => { deleted.push(id); tasks = tasks.filter(t => t.id !== id); }, updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id) || {}, ch); },
  notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; w.navigator.clipboard = { writeText: async () => {} }; } });
  await wait(500);
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ');
  const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  q('.tab[data-tab=planner]').click(); await wait(60);
  ok('t1 the Planner tab opens the page', !!q('.r8p') && /Planner/.test(txt(q('.pg-h'))));
  const need = txt(q('.r8p-need'));
  ok('n1 a goal behind → Re-plan', /"Spanish B2" is behind/.test(need) && qa('.r8p-need [data-act=r8-need]').some(b => /Re-plan/.test(b.textContent)), need);
  ok('n2 a sub-goal with a date and no tasks → Break into tasks', /The sub-goal "Atestare AM" of "Maths AM"/.test(need) && qa('.r8p-need [data-act=r8-need]').some(b => /Break into tasks/.test(b.textContent)), need);
  ok('n3 an exam soon without revision tasks → Exam prep', /"Atestare AM" is in 10 days and has no revision tasks yet/.test(need), need);
  ok('n4 a goal with nothing in the next 7 days → Plan next 2 weeks', /"Maths AM" has nothing planned in the next 7 days/.test(need), need);
  const wd = new Date().getDay();
  ok('n5 the week row only from Friday', (wd === 5 || wd === 6 || wd === 0) === /Next week \(from/.test(need), need);
  ok('n6 the app gets the number only (a calm dot in the sidebar)', JSON.parse(w.localStorage.getItem('gcHostData') || '{}').summary.planNeed === qa('.r8p-need .r8-need').length && !/Atestare/.test(JSON.stringify(JSON.parse(w.localStorage.getItem('gcHostData')).summary)));
  ok('s1 six cards to start a plan', qa('.r8p-start .r8-kind').length === 6);
  ok('h1 history is empty at first, help is on the page', /No AI plans yet/.test(txt(q('.r8p-hist'))) && !!q('#r8-help') && /PLAN v2/.test(txt(q('#r8-help'))));
  // a row opens the flow pre-filled
  qa('.r8p-need [data-act=r8-need]').find(b => /Exam prep/.test(b.textContent)).click(); await wait(40);
  ok('f1 Exam prep opens step 2 with the exam name and date filled in', q('.r8-steps .on') && /Options/.test(txt(q('.r8-steps .on'))) && q('#r8-exn').value === 'Atestare AM' && q('#r8-exd').value === day(10) && q('#r8-exp').value === 'p2');
  q('#r8-top').value = 'Limits\nDerivatives'; q('[data-r8=next]').click(); await wait(20);
  ok('f2 the prompt is for that exam and goes into the goal', /PLAN v2 exam/.test(q('#r8-prompt').value) && /The exam: Atestare AM, on /.test(q('#r8-prompt').value) && /Leave out GOAL and MEASURE/.test(q('#r8-prompt').value));
  q('[data-r8=copy]').click(); await wait(20);
  const dr = JSON.parse(w.localStorage.getItem('gcR8Drafts') || '[]');
  ok('d1 copying the prompt keeps a draft on this device', dr.length === 1 && dr[0].kind === 'exam' && dr[0].pid === 'p2' && dr[0].exPid === 'p2' && dr[0].topics === 'Limits\nDerivatives', JSON.stringify(dr));
  q('[data-r8=close]') ? q('[data-r8=close]').click() : doc.querySelector('.modal-bg').dispatchEvent(new w.MouseEvent('mousedown', { bubbles: true }));
  w.document.getElementById('modal-root').innerHTML = ''; q('.tab[data-tab=planner]').click(); await wait(40);
  ok('d2 "In progress" lists it with Continue and Delete', /In progress/.test(txt(q('.r8p-drafts'))) && /Exam prep · Maths AM/.test(txt(q('.r8p-drafts'))) && !!q('[data-act=r8-draft-go]') && !!q('[data-act=r8-draft-del]'));
  q('[data-act=r8-draft-go]').click(); await wait(40);
  ok('d3 Continue opens the paste step', !!q('#r8-in') && /Paste the answer/.test(txt(q('.r8-steps .on'))));
  w.document.getElementById('modal-root').innerHTML = '';
  // old drafts are dropped after 30 days
  w.localStorage.setItem('gcR8Drafts', JSON.stringify(dr.concat([{ id: 'old', kind: 'week', at: Date.now() - 31 * 86400000 }])));
  q('.tab[data-tab=goals]').click(); q('.tab[data-tab=planner]').click(); await wait(40);
  ok('d4 a draft older than 30 days is not shown', qa('[data-act=r8-draft-go]').length === 1);
  // the paste box: kind from PLAN v2, goal from the sub-goal names
  q('#r8p-in').value = 'Sure! Here it is:\n```\nPLAN v2 next-2-weeks\nTASK: ' + day(1) + ' | 40 min | Limits: exercises 1-10 | Atestare AM\nTASK: ' + day(2) + ' | 30 min | Derivatives: rules sheet | Atestare AM\nEND PLAN\n```';
  q('[data-act=r8p-read]').click(); await wait(60);
  ok('p1 the paste box opens the check and preview', !!q('#r8-pv') && /My next 2 weeks/.test(txt(q('#r8-out'))) && q('#r8-pv').querySelectorAll('.r8-it').length === 2);
  ok('p2 the goal is found from the sub-goal names', q('#r8-tgp') && q('#r8-tgp').value === 'p2', q('#r8-tgp') && q('#r8-tgp').value);
  ok('p3 the add button counts the tasks', /Add 2 tasks/.test(q('[data-r8=add]').textContent), q('[data-r8=add]').textContent);
  q('[data-r8=add]').click(); await wait(400);
  const g2 = JSON.parse(store.goal_p2);
  ok('p4 the tasks are added to that goal, linked to the sub-goal', tasks.filter(t => t.projectId === 'p2' && /Limits|Derivatives/.test(t.title)).length === 2 && Object.values(g2.taskMs).filter(v => v === 'm1').length === 2, JSON.stringify(g2.taskMs));
  ok('p5 it opens the goal page with a short note', !!q('.r8-note') && /Added 2 tasks/.test(txt(q('.r8-note'))));
  q('.tab[data-tab=planner]').click(); await wait(40);
  ok('h2 history lists the import across goals with Undo', /My next 2 weeks/.test(txt(q('.r8p-hist'))) && /Maths AM/.test(txt(q('.r8p-hist'))) && /2 tasks/.test(txt(q('.r8p-hist'))) && !!q('.r8p-hist [data-act=r8-undo]'));
  ok('h3 the sub-goal row is gone from "What needs planning"', !/The sub-goal "Atestare AM"/.test(txt(q('.r8p-need'))));
  q('.r8p-hist [data-act=r8-undo]').click(); await wait(400);
  ok('h4 Undo removes the tasks', deleted.length === 2 && !tasks.some(t => /Limits: exercises/.test(t.title)));
  q('.tab[data-tab=planner]').click(); await wait(40);
  ok('h5 the entry says undone, no Undo button', /undone/.test(txt(q('.r8p-hist'))) && !q('.r8p-hist [data-act=r8-undo]'));
  // planning settings
  q('#r8p-about').value = 'Student, second job'; q('#r8p-fav').value = 'Gemini'; q('#r8p-buf').value = '25'; q('#r8p-mode').value = 'deep';
  q('[data-act=r8p-save]').click(); await wait(60);
  const set = JSON.parse(store.settings);
  ok('g1 settings saved: about me, deep, favourite AI, spare time', set.aiAbout === 'Student, second job' && set.aiMode === 'deep' && set.aiFav === 'Gemini' && set.aiBuffer === 25, JSON.stringify([set.aiAbout, set.aiMode, set.aiFav, set.aiBuffer]));
  const pr = w.__gcTest.r8.prompt('new-goal', { mode: 'deep' });
  ok('g2 the prompt uses them', /About me: Student, second job/.test(pr) && /keep 25% as a buffer/.test(pr) && !/20% as a buffer/.test(pr) && /ONE short question at a time/.test(pr));
  q('.r8p-start .r8-kind[data-k="new-goal"]').click(); await wait(30); q('[data-r8=next]').click(); await wait(20);
  ok('g3 the favourite AI comes first', q('.r8-site').textContent === 'Gemini');
  ok('g4 the interview default follows the setting', /ONE short question at a time/.test(q('#r8-prompt').value));
  w.document.getElementById('modal-root').innerHTML = '';
  // phone width: one column (CSS rule present)
  ok('l1 one column on narrow screens', /@media \(max-width:860px\)\{\.r8p\{grid-template-columns:minmax\(0,1fr\)\}\}/.test(doc.head.innerHTML));
  ok('no script errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST FAIL', e); process.exit(1); });
