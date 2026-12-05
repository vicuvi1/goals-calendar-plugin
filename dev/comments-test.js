// Comments (goal and sub-goal) and Details (own label/value fields). usage: node comments-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [T('a', 'Seminar 3', { dueDay: day(0) })];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Matematica: trec AM și ALGA', theme: { primary: '#3f51b5' } }];
const store = {
  settings: JSON.stringify({ dailyLimitMin: 240, weekendLimitMin: 240, weekStart: 1, cards: { size: 'detailed' } /* round 9 G2: full card */ }),
  goal_p1: JSON.stringify({ deadline: day(45), startDay: day(-20), milestones: [{ id: 'mA', title: 'Atestare AM', date: day(3) }], taskMs: { a: 'mA' }, measure: { type: 'tasks', total: 0, weekly: 0 },
    comments: [{ id: 'c0', at: Date.now() - 86400000, text: 'Old note' }, { text: '' }, 'junk'], details: [{ id: 'd0', label: 'Evil', type: 'link', value: 'javascript:alert(1)' }, { label: 'Bad type', type: 'weird', value: 'x' }] }),
};
const calls = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  updateTask: async (id, u) => { Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async o => { const id = 'n' + tasks.length; tasks.push(T(id, o.title, { projectId: o.projectId })); return id; },
  addProject: async o => { const id = 'np' + projects.length; projects.push({ id, title: o.title, theme: { primary: '#607d8b' } }); calls.push(['addProject', o]); return id; },
  updateProject: async (id, u) => { Object.assign(projects.find(p => p.id === id), u); },
  startTracking: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = s => (q(s) ? q(s).textContent.replace(/\s+/g, ' ') : '');
  const ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const key = (el, k, o = {}) => el.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o)));
  const G = () => JSON.parse(store.goal_p1);
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  await wait(300);
  q('[data-tab=goals]').click(); await wait(40);
  ok('Comments tick off by default: no count on the card', !q('.goal-card .gc-cm'));
  q('.goal-card[data-id=p1]').click(); await wait(80);

  // bad saved data is cleaned on load, nothing lost that was valid
  ok('broken comments dropped, valid one kept', qa('.cm-card .cm').length === 1 && /Old note/.test(txt('.cm-card')));
  ok('javascript: detail link is not shown as a link', !q('.dt-card a[href^=javascript]') && qa('.dt-card .dt').length === 2);

  // comments: Enter saves, Shift+Enter does not
  const ta = () => q('.cm-card form.cm-add textarea');
  ta().value = 'Integrale still hard\nredo seminar 3'; key(ta(), 'Enter', { shiftKey: true }); await wait(60);
  ok('Shift+Enter does not save', qa('.cm-card .cm').length === 1 && ta().value.indexOf('Integrale') === 0);
  q('.cm-card .cm-mood.m2').click(); await wait(10);
  ok('mood picked in place (text kept)', q('.cm-card .cm-mood.m2').classList.contains('on') && ta().value.indexOf('Integrale') === 0);
  key(ta(), 'Enter'); await wait(80);
  const c1 = G().comments.find(c => /Integrale/.test(c.text));
  ok('Enter saves the comment with its mood', !!c1 && c1.mood === 2 && c1.text === 'Integrale still hard\nredo seminar 3' && c1.at > 0);
  ok('newest first', /Integrale/.test(txt('.cm-card .cm')) && qa('.cm-card .cm').length === 2);
  ok('mood face drawn with the plugin icons (svg, no emoji)', !!q('.cm-card .cm .cm-face.m2 svg'));
  ok('box is empty again and focused', ta().value === '');
  ok('header shows the latest first line', /Integrale still hard/.test(txt('#g-summary .gh-cm')) && !/redo seminar/.test(txt('#g-summary .gh-cm')));
  ta().value = '<b>bold?</b>'; ev(q('.cm-card form.cm-add'), 'submit'); await wait(80);
  ok('comment text is escaped', !q('.cm-card .cm-t b') && /<b>bold\?<\/b>/.test(txt('.cm-card .cm-t')));
  // edit
  q('.cm-card [data-act=cm-edit][data-id="' + c1.id + '"]').click(); await wait(40);
  q('#cm-e').value = 'Integrale better now'; q('.modal .cm-mood.m4').click(); q('.modal [data-s]').click(); await wait(80);
  const c1b = G().comments.find(c => c.id === c1.id);
  ok('edit saves text, mood and an edited mark', c1b.text === 'Integrale better now' && c1b.mood === 4 && c1b.edited > 0 && /edited/.test(txt('.cm-card [data-cid="' + c1.id + '"]')));
  // delete + undo
  q('.cm-card [data-act=cm-del][data-id="' + c1.id + '"]').click(); await wait(80);
  ok('delete', !G().comments.some(c => c.id === c1.id));
  q('.toast button').click(); await wait(80);
  ok('undo brings it back', G().comments.some(c => c.id === c1.id && c.text === 'Integrale better now'));

  // sub-goal comments: same component
  q('.sg[data-sg=mA] [data-act=sg-cm]').click(); await wait(40);
  const sta = q('.sg[data-sg=mA] form.cm-add textarea');
  ok('sub-goal comment box opens', !!sta);
  sta.value = 'Atestare: chapters 1-4'; key(sta, 'Enter'); await wait(80);
  ok('sub-goal comment saved on the milestone', (G().milestones[0].comments || []).length === 1 && G().comments.length === 3);
  ok('toggle shows "Comments (1)" and stays open', /Comments \(1\)/.test(txt('.sg[data-sg=mA] [data-act=sg-cm]')) && /chapters 1-4/.test(txt('.sg[data-sg=mA] .sg-cm')));

  // details
  const addDt = async (label, type, value, card) => {
    q('.dt-card [data-act=dt-edit][data-id=""]').click(); await wait(40);
    q('#dt-l').value = label; const t = q('#dt-t'); t.value = type; ev(t, 'change'); q('#dt-v').value = value; q('#dt-c').checked = !!card;
    ev(q('#dt-form'), 'submit'); await wait(80);
  };
  await addDt('Teacher', 'text', 'Popescu', true);
  await addDt('Bad link', 'link', 'javascript:alert(1)');
  ok('javascript: link refused', !G().details.some(x => x.label === 'Bad link') && /Only web links/.test(txt('.toast')));
  q('.modal [data-x]').click(); await wait(20);
  await addDt('Curs', 'link', 'moodle.example.ro/am', true);
  await addDt('Exam room', 'text', '404', true);
  const ds = G().details;
  ok('details saved with types', ds.some(x => x.label === 'Teacher' && x.value === 'Popescu' && x.card) && ds.some(x => x.label === 'Curs' && x.type === 'link' && x.value === 'https://moodle.example.ro/am'));
  ok('only 2 on the card: the third is saved without it', ds.find(x => x.label === 'Exam room').card === false);
  const a = q('.dt-card a[href="https://moodle.example.ro/am"]');
  ok('link opens in a new tab safely', a && a.target === '_blank' && /noopener/.test(a.rel));
  await addDt('Exam day', 'date', day(45));
  ok('date detail shows a friendly date', /in 45 days/.test(txt('.dt-card')));
  // reorder: up/down and drag
  const order = () => G().details.map(x => x.label).join('|');
  const before = order();
  q('.dt-card .dt[data-dt="' + ds.find(x => x.label === 'Teacher').id + '"] [data-act=dt-move][data-d="-1"]').click(); await wait(80);
  ok('move up', order().split('|').indexOf('Teacher') === before.split('|').indexOf('Teacher') - 1, order());
  const rows = qa('.dt-card .dt'), last = rows[rows.length - 1], first = rows[0];
  const dt = { setData() {}, effectAllowed: '', dropEffect: '' };
  const dragEv = (el, type) => { const e = new w.Event(type, { bubbles: true, cancelable: true }); e.dataTransfer = dt; el.dispatchEvent(e); };
  dragEv(last, 'dragstart'); dragEv(first, 'dragover'); dragEv(first, 'drop'); await wait(80);
  ok('drag to reorder', order().split('|')[0] === 'Exam day', order());
  // edit + delete with undo
  q('.dt-card [data-act=dt-edit][data-id="' + ds.find(x => x.label === 'Exam room').id + '"]').click(); await wait(40);
  q('#dt-v').value = '405'; ev(q('#dt-form'), 'submit'); await wait(80);
  ok('edit detail', G().details.find(x => x.label === 'Exam room').value === '405');
  const n0 = G().details.length;
  q('.dt-card [data-act=dt-del][data-id="' + ds.find(x => x.label === 'Exam room').id + '"]').click(); await wait(80);
  ok('delete detail', G().details.length === n0 - 1);
  q('.toast button').click(); await wait(80);
  ok('undo detail delete', G().details.length === n0);

  // Goals page card: details shown, comment count only with the tick
  q('[data-act=back]').click(); await wait(60);
  ok('card shows up to 2 "show on card" details', qa('.goal-card[data-id=p1] .gc-dt > span').length === 2 && /Teacher: Popescu/.test(txt('.goal-card[data-id=p1] .gc-dt')));
  ok('no comment count without the tick', !q('.goal-card .gc-cm'));
  q('[data-act=card-custom]').click(); await wait(40); q('.modal [data-k=cm]').checked = true; q('.modal [data-s]').click(); await wait(80);
  ok('with the tick: comment count on the card', /4 comments/.test(txt('.goal-card[data-id=p1] .gc-cm')), txt('.goal-card[data-id=p1] .gc-cm'));

  // copy goal: details yes, comments no
  const npid = await w.__gcTest.copyGoal('p1', 'Copie', false, false); await wait(100);
  const cg = JSON.parse(store['goal_' + npid] || '{}');
  ok('copy keeps details (new ids)', (cg.details || []).length === G().details.length && cg.details[0].id !== G().details[0].id);
  ok('copy has no comments (goal or sub-goal)', (cg.comments || []).length === 0 && !(cg.milestones || []).some(m => (m.comments || []).length));
  ok('no script errors', errs.length === 0, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
