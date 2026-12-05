// Bug hunt A: regression tests for bugs found in Today, Calendar, task features and the autopilot.
// usage: node bug-A-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const HTML = process.argv[2];
const M = 60000;
const ld = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function boot(o = {}) {
  const html = fs.readFileSync(o.html || HTML, 'utf8');
  const T0 = o.today || ld(new Date());
  const tasks = (o.tasks || []).map(t => Object.assign({ timeEstimate: 30 * M, timeSpent: 0, isDone: false, projectId: 'gM', tagIds: [], subTaskIds: [], created: 1 }, t));
  const projects = o.projects || [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'gM', title: 'Matematica AM', theme: { primary: '#3f51b5' } }, { id: 'gS', title: 'Spaniolă B1', theme: { primary: '#e91e63' } }];
  const store = Object.assign({ settings: JSON.stringify(o.set || {}) }, o.store || {}), updates = [], added = [], deleted = [];
  let n = 0;
  const api = Object.assign({
    getTasks: async () => tasks.map(t => JSON.parse(JSON.stringify(t))), getArchivedTasks: async () => (o.archived || []), getAllProjects: async () => projects.map(p => ({ ...p })), getAllTags: async () => (o.tags || []),
    getDayContext: async () => ({ todayStr: T0, startOfNextDayDiffMs: o.diff || 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, u) => { updates.push([id, JSON.parse(JSON.stringify(u))]); const t = tasks.find(x => x.id === id); if (!t) throw new Error('no task'); Object.assign(t, JSON.parse(JSON.stringify(u))); },
    addTask: async t => { const id = 'new' + (++n); added.push(t); tasks.push(Object.assign({ id, timeEstimate: 0, timeSpent: 0, isDone: false, tagIds: [], subTaskIds: [], created: Date.now() }, JSON.parse(JSON.stringify(t)))); return id; },
    deleteTask: async id => { deleted.push(id); const i = tasks.findIndex(x => x.id === id); if (i >= 0) tasks.splice(i, 1); }, startTracking: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {}, showSnack: () => {}, openDialog: async () => {},
  }, o.api || {});
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; if (o.before) o.before(w); } });
  const w = dom.window, errs = []; w.addEventListener('error', e => errs.push(e.message));
  await wait(o.wait || 700);
  const doc = w.document, q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = s => (q(s) ? q(s).textContent : '').replace(/\s+/g, ' ').trim();
  const tab = async t => { const b = q('.tab[data-tab=' + t + ']'); b.click(); await wait(80); };
  return { w, doc, q, qa, txt, tab, tasks, store, updates, added, deleted, errs, G: w.__gcTest, T0, SET: () => JSON.parse(store.settings) };
}
let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + JSON.stringify(extra) : '')); };
const GS = JSON.stringify({ startDay: '2026-10-01', milestones: [], measure: { type: 'tasks', total: 0 } });

(async () => {
  // A1: undoing an autopilot run takes back only its moves: a tick and a pin made after the run stay
  {
    const E = await boot({ today: '2026-11-30', set: { ap: { level: 'off' } }, tasks: [{ id: 'a', title: 'Vocab', projectId: 'gS', dueDay: '2026-11-28' }, { id: 'b', title: 'Other', projectId: 'gS', dueDay: '2026-12-02' }], store: { goal_gS: GS } });
    const R = E.G.r14, p = R.run('repair'), res = await R.apply(p);
    ok('A1 setup: the repair moved the missed task to today', res.n === 1 && E.tasks[0].dueDay === '2026-11-30', E.tasks[0]);
    E.tasks[0].isDone = true; await E.G.reload();
    E.w.document.querySelector('.tab[data-tab=today]').click(); await wait(50);
    R.cfg().pin.b = 1; await R.undo(res.logId); await wait(50);
    ok('A1 undo puts the day back', E.tasks[0].dueDay === '2026-11-28', E.tasks[0]);
    ok('A1 undo keeps the task ticked done after the run', E.tasks[0].isDone === true, E.tasks[0]);
    ok('A1 undo keeps a pin made after the run', !!(E.SET().ap.pin || {}).b, E.SET().ap);
    E.w.close();
  }
  // A2: a deleted task restored from the trash is not made again by Ctrl+Z (the toast's Undo stays on the stack)
  {
    const E = await boot({ today: '2026-11-30', tasks: [{ id: 'a', title: 'Vocab', projectId: 'gS', dueDay: '2026-11-30' }, { id: 'b', title: 'Other', projectId: 'gS' }], store: { goal_gS: GS } });
    await E.G.r10.del('a'); await E.G.r11t.wait();
    await E.G.r11t.trashDialog(); await wait(30);
    E.q('[data-r11rs]').click(); await wait(150); await E.G.r11t.wait();
    ok('A2 setup: restored from the trash', E.tasks.filter(t => t.title === 'Vocab').length === 1);
    if (E.q('.modal [data-x]')) E.q('.modal [data-x]').click();
    await E.G.r6.undoLast(); await wait(150);
    ok('A2 Ctrl+Z afterwards does not make a second copy', E.tasks.filter(t => t.title === 'Vocab').length === 1, E.tasks.map(t => t.title));
    await E.G.r11t.batchDelete(['b']); await E.G.r11t.wait();
    await E.G.r6.undoLast(); await wait(150);
    ok('A2 Undo of a select-many delete still brings the task back', E.tasks.filter(t => t.title === 'Other').length === 1, E.tasks.map(t => t.title));
    E.w.close();
  }
  // A3: autopilot start times (D3) keep out of a work shift (round 16), also one that began the evening before
  {
    const T1 = '2026-12-01', T2 = '2026-12-02', hm = s => +s.slice(0, 2) * 60 + +s.slice(3);
    const E = await boot({ today: '2026-11-30', set: { ap: { level: 'off', dayFrom: '05:00', endAt: '23:00' }, shifts: { weekly: [], once: [{ day: T1, from: '05:00', to: '17:00' }, { day: T1, from: '22:00', to: '06:00' }] } },
      tasks: [{ id: 'a', title: 'Vocab', projectId: 'gS', dueDay: T1, timeEstimate: 60 * M }, { id: 'b', title: 'Read', projectId: 'gS', dueDay: T2, timeEstimate: 30 * M, created: 2 }], store: { goal_gS: GS } });
    const R = E.G.r14;
    const p1 = R.run('times', { day: T1, manual: true }), r1 = p1.rows.find(r => r.id === 'a');
    ok('A3 a task on a day with a 5–17 shift starts after the shift and its break', r1 && hm(r1.toAt) >= 17 * 60 + 10 && hm(r1.toAt) + 60 <= 22 * 60 - 10, p1.rows);
    const p2 = R.run('times', { day: T2, manual: true }), r2 = p2.rows.find(r => r.id === 'b');
    ok('A3 the night shift (22–06) of the evening before keeps the next morning free until after 06:00', r2 && hm(r2.toAt) >= 6 * 60 + 10, p2.rows);
    E.w.close();
  }
  // A4: a sub-task of a pinned task is locked (G4) everywhere, also for start times
  {
    const T1 = '2026-12-01';
    const E = await boot({ today: '2026-11-30', set: { ap: { level: 'off', pin: { p: 1 } } },
      tasks: [{ id: 'p', title: 'Project', projectId: 'gS', subTaskIds: ['k'], dueDay: T1 }, { id: 'k', title: 'Part 1', projectId: 'gS', parentId: 'p', dueDay: T1, timeEstimate: 30 * M }, { id: 'f', title: 'Free one', projectId: 'gS', dueDay: T1, created: 3 }], store: { goal_gS: GS } });
    const R = E.G.r14, p = R.run('times', { day: T1, manual: true });
    ok('A4 setup: the sub-task reads as pinned', R.lock('k') === 'pinned', R.lock('k'));
    ok('A4 start times leave the sub-task of a pinned task alone', p.rows.some(r => r.id === 'f') && !p.rows.some(r => r.id === 'k'), p.rows);
    E.w.close();
  }
  // A5: with a later day start (startOfNextDayDiffMs 4 h), at 01:00 the logical day is still yesterday: start times are not put in its past morning
  {
    const E = await boot({ today: '2026-11-30', diff: 4 * 3600000, set: { ap: { level: 'off', dayFrom: '09:00', endAt: '23:00' } },
      tasks: [{ id: 'a', title: 'Vocab', projectId: 'gS', dueDay: '2026-11-30', timeEstimate: 30 * M }], store: { goal_gS: GS } });
    const R = E.G.r14; R.setNow(new Date(2026, 11, 1, 1, 0).getTime());
    const p = R.run('times', { day: '2026-11-30', manual: true }), ts = p.rows[0] ? E.G.r10.at('2026-11-30', p.rows[0].toAt) : 0;
    ok('A5 no start time before now', p.rows.every(() => ts >= new Date(2026, 11, 1, 1, 0).getTime()), [p.rows, p.note]);
    E.w.close();
  }
  // A6: "Remove the extra" / "Cut to" on a timer left running keep the time tracked on that task later the same day
  {
    const H = 3600000, run = { id: 'a', day: '2026-11-30', base: 30 * M, gain: 3 * H, from: 1 };
    const E = await boot({ today: '2026-11-30', before: w => { w.localStorage.setItem('gc_r11a_runs', JSON.stringify([run])); },
      tasks: [{ id: 'a', title: 'Vocab', projectId: 'gS', dueDay: '2026-11-30', timeSpentOnDay: { '2026-11-30': 30 * M + 3 * H + H }, timeSpent: 30 * M + 4 * H }], store: { goal_gS: GS } });
    await E.tab('today'); await wait(50);
    const rm = E.q('[data-act=r11a-run-rm]');
    ok('A6 setup: the timer line shows', !!rm);
    if (rm) { rm.click(); await wait(80); }
    ok('A6 "Remove the extra" takes off only the 3 h run, the 30 m before and the 1 h after stay', E.tasks[0].timeSpentOnDay['2026-11-30'] === 30 * M + H, E.tasks[0].timeSpentOnDay);
    E.w.close();
    const E2 = await boot({ today: '2026-11-30', before: w => { w.localStorage.setItem('gc_r11a_runs', JSON.stringify([run])); },
      tasks: [{ id: 'a', title: 'Vocab', projectId: 'gS', dueDay: '2026-11-30', timeSpentOnDay: { '2026-11-30': 30 * M + 3 * H + H }, timeSpent: 30 * M + 4 * H }], store: { goal_gS: GS } });
    await E2.tab('today'); await wait(50);
    const sel = E2.q('select[data-r11a-cut]'); if (sel) { sel.value = String(H); E2.q('[data-act=r11a-run-cut]').click(); await wait(80); }
    ok('A6 "Cut to 1h" makes the run 1 h and keeps the rest', E2.tasks[0].timeSpentOnDay['2026-11-30'] === 30 * M + H + H, E2.tasks[0].timeSpentOnDay);
    E2.w.close();
  }
  // A7: one-line add: "pe 5 ianuarie" / "on Dec 5" read the whole date words, the "pe" / "on" does not stay in the title
  {
    const E = await boot({ today: '2026-11-30', store: { goal_gS: GS } });
    const a = E.G.parseQuick('Proiect pe 5 ianuarie'), b = E.G.parseQuick('Call mom on Dec 5'), c = E.G.parseQuick('Tema #spaniola pe 3 decembrie la 18');
    ok('A7 "Proiect pe 5 ianuarie" → title "Proiect", Jan 5', a.title === 'Proiect' && a.day === '2027-01-05', a);
    ok('A7 "Call mom on Dec 5" → title "Call mom", Dec 5', b.title === 'Call mom' && b.day === '2026-12-05', b);
    ok('A7 "#goal" with Romanian date and time words', c.title === 'Tema' && c.pid === 'gS' && c.day === '2026-12-03' && c.at === '18:00', c);
    E.w.close();
  }
  // A8: undoing a week draft that made a "kept alive" task does not delete it once you worked on it (time on it)
  {
    const E = await boot({ today: '2026-11-30', set: { ap: { level: 'off' } }, tasks: [{ id: 'm', title: 'Old', projectId: 'gM', isDone: true, doneOn: Date.now() - 40 * 86400000 }],
      store: { goal_gS: GS, goal_gM: JSON.stringify({ startDay: '2026-09-01', milestones: [], measure: { type: 'tasks', total: 0 } }) } });
    const R = E.G.r14, p = R.run('week'), mk = p.rows.filter(r => r.newTask);
    ok('A8 setup: the week draft makes a small new task for a quiet goal', mk.length >= 1, p.rows);
    const res = await R.apply(p), nid = res.done.filter(r => r.newTask).map(r => r.id)[0], nt = E.tasks.find(t => t.id === nid);
    ok('A8 setup: the new task exists', !!nt, res.done);
    if (nt) { nt.timeSpentOnDay = { '2026-11-30': 20 * M }; nt.timeSpent = 20 * M; }
    await E.G.reload(); await R.undo(res.logId); await wait(50);
    ok('A8 the task with time on it is kept by the undo', !!E.tasks.find(t => t.id === nid), E.deleted);
    E.w.close();
  }
  // A9: Check my data: steps with the same name under two different tasks ("Read" in lesson 1 and lesson 2) are not "the same title twice"
  {
    const E = await boot({ today: '2026-11-30', store: { goal_gS: GS }, tasks: [
      { id: 'l1', title: 'Lesson 1', projectId: 'gS', subTaskIds: ['s1'] }, { id: 's1', title: 'Read', projectId: 'gS', parentId: 'l1' },
      { id: 'l2', title: 'Lesson 2', projectId: 'gS', subTaskIds: ['s2'] }, { id: 's2', title: 'Read', projectId: 'gS', parentId: 'l2' },
      { id: 'x1', title: 'Essay', projectId: 'gS', created: 1 }, { id: 'x2', title: 'essay ', projectId: 'gS', created: 2 }] });
    E.G.r11a.check(); await wait(30);
    const secs = E.qa('.r11a-cs-sec').filter(s => /Same title twice/.test(s.textContent)), rows = secs.length ? [...secs[0].querySelectorAll('.r11a-row')].map(r => r.dataset.rid) : [];
    ok('A9 only the real copy (Essay) is listed, not the two "Read" steps', rows.join() === 'x2', rows);
    E.w.close();
  }
  // A10: the "Proposed" plan for today leaves out a task you gave a later day after the draft was made
  {
    const E = await boot({ today: '2026-11-30', set: { ap: { level: 'suggest', draft: { for: '2026-11-30', at: 1, rows: [{ id: 'a', min: 30, why: 'x' }, { id: 'b', min: 30, why: 'y' }] } } }, store: { goal_gS: GS },
      tasks: [{ id: 'a', title: 'Vocab', projectId: 'gS' }, { id: 'b', title: 'Grammar', projectId: 'gS', dueDay: '2026-12-04' }] });
    const rows = E.G.r14.draftRows().map(r => r.id);
    ok('A10 the draft still offers the task with no day, not the one moved to Friday', rows.join() === 'a', rows);
    E.w.close();
  }
  console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
})();
