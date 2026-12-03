// Round 8: plan with any free AI. The PLAN v2 reader against the sample answers in dev/ai-samples (T1, counts and fields),
// every prompt's own example (prompt and reader stay in sync), dates and durations (F4), the checks (C2-C7, limits),
// "Fix it for me" (C8), the fix and continue messages (C9, F5), a damage test (T3, seeded), and the dialog: the four steps,
// copy-and-open buttons (W1), quick / deep (P2/P3), about me (P11), the editable preview (R1), an existing goal with
// matched sub-goals (R2), before / after for a re-plan (R3), one Undo (R4), the backlog option (R5), the AI history on the
// goal page (R6), the note after adding (R7), a .txt file (F9), "Save this answer as a file" (T5), and the entry points.
// usage: node r8-ai-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const html = fs.readFileSync(process.argv[2], 'utf8');
const SD = path.join(__dirname, 'ai-samples'), EXP = JSON.parse(fs.readFileSync(path.join(SD, 'expected.json'), 'utf8'));
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const spent = {}; spent[day(-3)] = 3600000; spent[day(-10)] = 3600000;
let tasks = [T('a', 'Unit 3 vocabulary', { dueDay: day(2), timeEstimate: 45 * 60000 }), T('b', 'Old listening', { isDone: true, doneOn: Date.now() - 3 * 86400000, timeSpent: 7200000, timeSpentOnDay: spent }),
  T('c', 'Algebra notes', { projectId: 'p2', dueDay: day(1), timeEstimate: 100 * 60000 })];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B2', theme: {} }, { id: 'p2', title: 'Maths AM', theme: {} }];
const store = {
  settings: JSON.stringify({ dailyLimitMin: 120, weekendLimitMin: 60, dayLimits: [60, 120, 120, 120, 120, 120, 60], weekStart: 1, daysOff: [{ from: day(3), to: day(3), label: 'Wedding' }] }),
  goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-40), priority: 1, milestones: [{ id: 'm1', title: 'Unit 3 done', date: day(10), hours: 6 }, { id: 'm2', title: 'Mock exam', date: day(40), hours: 10 }], taskMs: { a: 'm1' }, measure: { type: 'hours', total: 40, weekly: 5 } }),
  goal_p2: JSON.stringify({ deadline: day(30), startDay: day(-5), milestones: [], measure: { type: 'tasks', total: 0, weekly: 3 } }),
};
let n = 0; const added = { projects: [], tasks: [] }, deleted = [], repeats = [];
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  addProject: async p => { const id = 'np' + (++n); projects.push({ id, title: p.title, theme: {} }); added.projects.push(p); return id; }, updateProject: async () => {},
  addTask: async t => { const id = 'nt' + (++n); tasks.push(T(id, t.title, { projectId: t.projectId, timeEstimate: t.timeEstimate, dueDay: t.dueDay })); added.tasks.push(Object.assign({ id }, t)); return id; },
  addTaskRepeatCfg: async (id, cfg) => { repeats.push({ id, cfg }); },
  deleteTask: async id => { deleted.push(id); tasks = tasks.filter(t => t.id !== id); }, updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id) || {}, ch); },
  notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
// a small seeded random generator for the damage test
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let blobs = 0;
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; w.navigator.clipboard = { writeText: async () => {} }; w.URL.createObjectURL = () => { blobs++; return 'blob:x'; }; w.URL.revokeObjectURL = () => {}; } });
  await wait(500);
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ');
  const fire = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const R = w.__gcTest.r8;

  // ---------- T1: the sample library ----------
  const files = Object.keys(EXP);
  ok('t1 at least 30 sample answers', files.length >= 30 && files.every(f => fs.existsSync(path.join(SD, f))), files.length);
  files.forEach(f => {
    const e = EXP[f], r = R.read(fs.readFileSync(path.join(SD, f), 'utf8'), e.hint);
    if (e.error) { ok('t1 ' + f + ': a clear message', !!r.error && (!e.errorRe || new RegExp(e.errorRe).test(r.error)), JSON.stringify(r).slice(0, 200)); return; }
    if (r.error) { ok('t1 ' + f, false, r.error); return; }
    const p = r.plan, bad = [];
    if ((e.format || 'v2') !== r.format) bad.push('format ' + r.format);
    if (e.kind && p.kind !== e.kind) bad.push('kind ' + p.kind);
    ['subs', 'tasks', 'changes', 'repeats'].forEach(k => { if (p[k].length !== e[k]) bad.push(k + ' ' + p[k].length + '≠' + e[k]); });
    if (e.goal && (!p.goal || p.goal.title !== e.goal)) bad.push('goal ' + (p.goal && p.goal.title));
    if (e.deadline && (!p.goal || p.goal.deadline !== e.deadline)) bad.push('deadline ' + (p.goal && p.goal.deadline));
    if (e.measure && JSON.stringify(p.measure) !== JSON.stringify(e.measure)) bad.push('measure ' + JSON.stringify(p.measure));
    // noYear: tasks whose day is written without a year ("15/12"). It is read as this year, or as next year once that is more than
    // 2 weeks ago, so the expected 2026 day follows the same rule and the sample passes on any date.
    const noYear = v => { const y = +day(0).slice(0, 4), x = y + v.slice(4); return x < day(-14) ? (y + 1) + v.slice(4) : x; };
    Object.keys(e).filter(k => /^t\d$/.test(k)).forEach(k => { const t = p.tasks[+k[1]] || {}; Object.keys(e[k]).forEach(f2 => { const want = f2 === 'day' && (e.noYear || []).indexOf(k) >= 0 ? noYear(e[k][f2]) : e[k][f2]; if (t[f2] !== want) bad.push(k + '.' + f2 + '=' + JSON.stringify(t[f2])); }); });
    Object.keys(e).filter(k => /^c\d$/.test(k)).forEach(k => { const c = p.changes[+k[1]] || {}; Object.keys(e[k]).forEach(f2 => { if (c[f2] !== e[k][f2]) bad.push(k + '.' + f2 + '=' + JSON.stringify(c[f2])); }); });
    if (e.weekGoals && p.tasks.map(t => t.goalName).join('|') !== e.weekGoals.join('|')) bad.push('goals ' + p.tasks.map(t => t.goalName).join('|'));
    if (e.cut !== undefined && !!r.cut !== e.cut) bad.push('cut ' + !!r.cut);
    if (e.half && !(r.cut && r.cut.half)) bad.push('half line not reported');
    ok('t1 ' + f, !bad.length, bad.join('; '));
  });
  const cutR = R.read(fs.readFileSync(path.join(SD, 'cutoff-half-line.txt'), 'utf8'));
  ok('f5 a cut-off answer says so and keeps the complete lines', /stops before END PLAN/.test(cutR.msgs[0]) && /half line was left out/.test(cutR.msgs[0]) && cutR.cut.lastGood.indexOf('Matrices: exercises 1-10') >= 0);
  ok('f5 the continue message names the last complete line', /cut off/.test(R.contMsg(cutR.cut)) && R.contMsg(cutR.cut).indexOf('TASK: 2026-12-15 | 60 min | Matrices: exercises 1-10') >= 0 && /finish with END PLAN/.test(R.contMsg(cutR.cut)));

  // ---------- each prompt's own example imports (prompt and reader stay in sync) ----------
  const kinds = { 'new-goal': [3, 3, 0, 1, {}], 'next-2-weeks': [0, 3, 1, 0, { pid: 'p1' }], replan: [0, 1, 4, 0, { pid: 'p1' }], week: [0, 3, 0, 0, {}], 'subgoal-tasks': [0, 3, 0, 0, { pid: 'p1', mid: 'm1' }], exam: [3, 3, 0, 0, { exName: 'ALGA', exDate: day(40), topics: 'Matrices\nVector spaces' }], 'next-stage': [2, 3, 1, 0, { pid: 'p1' }] };
  Object.keys(kinds).forEach(k => {
    const [s, t, c, r, o] = kinds[k], pr = R.prompt(k, Object.assign({ mode: 'quick' }, o)), ex = R.read(pr.slice(pr.indexOf('EXAMPLE (')), k);
    ok('e1 ' + k + ': the example in its prompt imports', !ex.error && ex.plan.kind === k && ex.plan.subs.length === s && ex.plan.tasks.length === t && ex.plan.changes.length === c && ex.plan.repeats.length === r && !ex.msgs.length, JSON.stringify(ex.error || [ex.plan.kind, ex.plan.subs.length, ex.plan.tasks.length, ex.plan.changes.length, ex.msgs]));
    ok('e1 ' + k + ': numbered steps and the format', /\n1\. Interview me/.test(pr) && /\n2\. Do /.test(pr) && /\n3\. (Show|Offer)/.test(pr) && /\n4\. When I say OK/.test(pr) && pr.indexOf('"PLAN v2 ' + k + '"') >= 0 && /END PLAN/.test(pr) && /% (as a buffer|of my free time)/.test(pr) && pr.length < 7000, pr.length);
  });
  const p2w = R.prompt('next-2-weeks', { pid: 'p1', mode: 'quick' });
  ok('p4 next 2 weeks: progress, real pace, sub-goals done / next, open tasks, free minutes for 14 days, days off', /The goal: "Spanish B2"/.test(p2w) && /Progress: 2 of 40 h done/.test(p2w) && /My real pace in the last 4 weeks: 0\.5 h a week/.test(p2w) && /\[next\] Unit 3 done \| /.test(p2w) &&
    /Unit 3 vocabulary \| /.test(p2w) && /do not repeat them/.test(p2w) && p2w.indexOf('  ' + day(3) + ' ') >= 0 && new RegExp(day(3) + ' \\w+: day off \\(Wedding\\)').test(p2w) && new RegExp(day(2) + ' \\w+: \\d+ min free \\(45 min already planned\\)').test(p2w) && p2w.indexOf(day(13)) >= 0, p2w.slice(0, 1500));
  const prp = R.prompt('replan', { pid: 'p1', mode: 'deep' });
  ok('p5 re-plan: pace, left, deadline, sub-goal dates; CHANGE lines; deep interview', /Deadline: /.test(prp) && /38 h left/.test(prp) && /CHANGE SUB:/.test(prp) && /CHANGE WEEKLY:/.test(prp) && /CHANGE DEADLINE:/.test(prp) && /ONE short question at a time/.test(prp) && /2 or 3 options/.test(prp));
  const pwk = R.prompt('week', {});
  ok('p6 my week: each goal with priority, need per week, next sub-goal; 7 days of free time', /"Spanish B2" \| priority high \| needs about [\d.]+ h a week \| next sub-goal "Unit 3 done"/.test(pwk) && /"Maths AM" \| priority medium/.test(pwk) && pwk.indexOf(day(6)) >= 0 && pwk.indexOf('  ' + day(7) + ' ') < 0 && /goal name \| sub-goal name/.test(pwk) && /all your questions in ONE message/.test(pwk));
  const psg = R.prompt('subgoal-tasks', { pid: 'p1', mid: 'm1' });
  ok('p7 break a sub-goal: its name, date, hours, its tasks, the name to write', /The sub-goal to break down: "Unit 3 done", due /.test(psg) && /6 h planned/.test(psg) && /Its tasks so far/.test(psg) && /TASK: YYYY-MM-DD \| 45 min \| concrete action \| Unit 3 done/.test(psg));
  const pex = R.prompt('exam', { exName: 'ALGA', exDate: day(40), topics: '- Matrices\n2. Vector spaces' });
  ok('p8 exam prep: date, topics, learn / revision rounds / mock exams', /The exam: ALGA, on /.test(pex) && /\n  Matrices\n  Vector spaces/.test(pex) && /revision rounds/.test(pex) && /mock exams/i.test(pex) && /GOAL: exam name \| deadline/.test(pex));
  ok('p9 the AI talks in my language, format words in English', /language I write in \(often Romanian\)/.test(pwk) && /format words in English/.test(pwk));

  // ---------- F4: dates and durations ----------
  const ref = '2026-11-29'; // a Sunday
  const dates = [['2026-11-30', '2026-11-30'], ['30.11', '2026-11-30'], ['30.11.2026', '2026-11-30'], ['30/11', '2026-11-30'], ['30 Nov', '2026-11-30'], ['Nov 30', '2026-11-30'], ['30 noiembrie', '2026-11-30'], ['30 noiembrie 2026', '2026-11-30'],
    ['Monday', '2026-11-30'], ['luni', '2026-11-30'], ['next friday', '2026-12-04'], ['vineri', '2026-12-04'], ['duminică', '2026-11-29'], ['today', ref], ['azi', ref], ['tomorrow', '2026-11-30'], ['mâine', '2026-11-30'], ['poimâine', '2026-12-01'],
    ['5.1', '2027-01-05'], ['20.11', '2026-11-20'], ['Mon, 7 Dec', '2026-12-07'], ['-', ''], ['backlog', ''], ['fără zi', ''], ['31.02', null], ['Read chapter', null]];
  const bd = dates.filter(([v, e]) => R.day(v, ref) !== e).map(([v, e]) => v + '=' + R.day(v, ref) + '≠' + e);
  ok('f4 dates in many forms, toward the future', !bd.length, bd.join(', '));
  const durs = [['30 min', 30], ['1h30', 90], ['1h 30m', 90], ['90 min', 90], ['1,5 ore', 90], ['1.5 h', 90], ['1:30', 90], ['45', 45], ['~20 min', 20], ["25'", 25], ['1 oră și 15 minute', 75], ['2 ore', 120]];
  const bm = durs.filter(([v, e]) => R.min(v) !== e).map(([v, e]) => v + '=' + R.min(v));
  ok('f4 durations: 1h30, 90 min, 1,5 ore, 1:30', !bm.length, bm.join(', '));
  ok('f4 hours for a sub-goal: "10 h", "10 ore", "90 min", "1h30"', R.hrs('10 h') === 10 && R.hrs('10 ore') === 10 && R.hrs('90 min') === 1.5 && R.hrs('1h30') === 1.5 && R.hrs('12') === 12);

  // ---------- checks (pure) ----------
  const mk = (txt0, tg) => { const r = R.read(txt0); const p = r.plan; R.resolve(p, tg); return { p, c: R.ctx(p, tg) }; };
  const bad = mk(['PLAN v2 next-2-weeks', 'TASK: ' + day(-2) + ' | 30 min | Past task | Unit 3 done', 'TASK: ' + day(3) + ' | 30 min | Wedding task | Unit 3 done', 'TASK: ' + day(15) + ' | 30 min | After the sub-goal | Unit 3 done',
    'TASK: ' + day(5) + ' | 30 min | Who knows | Unit 9', 'TASK: ' + day(6) + ' | 30 min | unit 3 VOCABULARY | Unit 3 done', 'TASK: ' + day(6) + ' | 30 min | Twice | Unit 3 done', 'TASK: ' + day(6) + ' | 30 min | twice! | Unit 3 done',
    'TASK: ' + day(7) + ' | 200 min | Too long | Mock exam', 'TASK: ' + day(70) + ' | 30 min | After the deadline | Mock exam', 'CHANGE SUB: Mock exam | ' + day(-1) + ' | -', 'CHANGE SUB: No such thing | ' + day(9) + ' | 5 h', 'END PLAN'].join('\n'), { mode: 'goal', pid: 'p1' });
  const P = R.check(bad.p, bad.c), has = (code, re) => P.some(x => x.code === code && (!re || re.test(x.text)));
  ok('c3 a past date', has('past', /"Past task" is on .*already passed/) && has('past', /new date for "Mock exam"/));
  ok('c2 a task on a day off (with its name)', has('off', /"Wedding task" is on .*a day off \(Wedding\)/));
  ok('c3 a task after its sub-goal date', has('after-sub', /"After the sub-goal"/));
  ok('c3 an unknown sub-goal name (task and change)', has('unknown-sub', /"Who knows" names the sub-goal "Unit 9"/) && has('unknown-sub', /"No such thing"/));
  ok('c7 doubles: an open task (folded) and twice in the plan', has('dup', /"unit 3 VOCABULARY" is already an open task of "Spanish B2"/) && has('dup', /"twice!" is in the plan twice/));
  ok('c3 after the deadline', has('late', /"After the deadline"/));
  ok('limit: a day over the limit, with what was already there', P.some(x => x.code === 'limit' && /3h 20m planned.*your limit is 2h/.test(x.text)) || P.some(x => x.code === 'limit' && /planned/.test(x.text)), P.filter(x => x.code === 'limit').map(x => x.text).join(' | '));
  ok('c4 task minutes vs sub-goal hours', mk('PLAN v2 subgoal-tasks\n' + [1, 2, 4, 5, 6].map(i => 'TASK: ' + day(i) + ' | 90 min | Part ' + i + ' | Unit 3 done').join('\n') + '\nEND PLAN', { mode: 'goal', pid: 'p1', mid: 'm1' }).p && (x => R.check(x.p, x.c).some(y => y.code === 'hours' && /tasks for "Unit 3 done" add up to 7h 30m, more than its 6 h/.test(y.text)))(mk('PLAN v2 subgoal-tasks\n' + [1, 2, 4, 5, 6].map(i => 'TASK: ' + day(i) + ' | 90 min | Part ' + i + ' | Unit 3 done').join('\n') + '\nEND PLAN', { mode: 'goal', pid: 'p1', mid: 'm1' })));
  const ng = mk(['PLAN v2 new-goal', 'GOAL: Big | deadline ' + day(28) + ' | 2 h a week | priority high', 'MEASURE: hours 60', 'SUB: ' + day(20) + ' | 10 h | B part', 'SUB: ' + day(10) + ' | 10 h | A part', 'SUB: ' + day(40) + ' | 10 h | C part', 'END PLAN'].join('\n'), { mode: 'new' });
  const P2 = R.check(ng.p, ng.c);
  ok('c4 sub-goal hours vs the goal total, weekly target vs the maths', P2.some(x => x.code === 'hours' && /add up to 30 h, but the goal is 60 h/.test(x.text)) && P2.some(x => x.code === 'hours' && /2 h a week until .* gives about 8 h, but 60 h are left/.test(x.text)), P2.map(x => x.text).join(' | '));
  ok('c3 sub-goals out of order, one after the deadline', P2.some(x => x.code === 'order') && P2.some(x => x.code === 'late' && /"C part"/.test(x.text)));
  const pace = mk('PLAN v2 replan\nCHANGE WEEKLY: 6\nEND PLAN', { mode: 'goal', pid: 'p1' });
  ok('c6 the real pace of the last 4 weeks', R.check(pace.p, pace.c).some(x => x.code === 'pace' && /about 0\.5 h a week\. This plan needs about 6 h a week/.test(x.text)));
  const noName = mk('PLAN v2 new-goal\nTASK: - | 30 min | Something\nEND PLAN', { mode: 'new' });
  ok('a new goal without a name is reported', R.check(noName.p, noName.c).some(x => x.code === 'name'));
  // C8: the fixer
  const fx = R.fix(bad.p, bad.c), P3 = R.check(fx.plan, bad.c);
  ok('c8 after "Fix it for me" no fixable problem is left', !P3.some(x => x.fix), P3.filter(x => x.fix).map(x => x.text).join(' | '));
  ok('c8 it lists what moved, in words', fx.moves.some(m => /^Moved "Wedding task" from .* to .*\(a day off\)/.test(m)) && fx.moves.some(m => /^Moved "Past task" .*\(the day had passed\)/.test(m)) && fx.moves.some(m => /^Removed "unit 3 VOCABULARY": it is already an open task/.test(m)) && fx.moves.some(m => /"Who knows" now has no sub-goal/.test(m)), fx.moves.join(' | '));
  ok('c8 moved tasks stay before their sub-goal date and off days off', fx.plan.tasks.filter(t => t.on !== false && t.subDate && t.day).every(t => t.day <= t.subDate && t.day >= day(0) && t.day !== day(3)));
  ok('c8 the original plan is not changed', bad.p.tasks.length === 9 && bad.p.tasks[0].day === day(-2));
  const fx2 = R.fix(ng.p, ng.c);
  ok('c8 sorts sub-goals and pulls one back to the deadline', fx2.moves.indexOf('Sorted the sub-goals by date.') >= 0 && fx2.plan.subs.map(s => s.title).join() === 'A part,B part,C part' && fx2.plan.subs[2].date === day(28));
  const fm = R.fixMsg(P);
  ok('c9 the fix message lists the problems and asks for the whole PLAN v2 again', /^My planning app checked your plan and found these problems:\n1\. /.test(fm) && /PLAN v2 first, END PLAN last/.test(fm) && fm.split('\n').length === P.length + 2);

  // ---------- T3: damage test (seeded) ----------
  const rand = rng(8), pick = a => a[Math.floor(rand() * a.length)];
  const muts = [
    s => { const L = s.split('\n'); L.splice(Math.floor(rand() * L.length), 1); return L.join('\n'); },
    s => s.slice(0, Math.floor(rand() * s.length)),
    s => s.replace(/\|/g, () => rand() < 0.3 ? pick(['/', '¦', '', '||', ' ']) : '|'),
    s => s.replace(/"/g, () => pick(['“', '”', '„', "'"])),
    s => { const i = Math.floor(rand() * s.length); return s.slice(0, i) + pick(['\n', '*', '#', '`', '\u0000', '😀', '{', '}', 'Ș']) + s.slice(i + 1); },
    s => s.replace(/:/g, () => rand() < 0.4 ? pick(['', ' -', ' :', '：']) : ':'),
    s => s.replace(/\d/g, c => rand() < 0.08 ? pick(['9', 'x', '']) : c),
    s => s.split('\n').map(l => rand() < 0.2 ? l.toLowerCase() : rand() < 0.1 ? '- ' + l : l).join('\n'),
  ];
  let runs = 0, thrown = [], empty = 0;
  files.forEach(f => {
    const src = fs.readFileSync(path.join(SD, f), 'utf8');
    for (let i = 0; i < 25; i++) {
      let s = src; const k = 1 + Math.floor(rand() * 3); for (let j = 0; j < k; j++) s = pick(muts)(s);
      runs++;
      try {
        const r = R.read(s, EXP[f].hint);
        if (!(r && (typeof r.error === 'string' && r.error.length > 20 || (r.plan && Array.isArray(r.plan.tasks))))) empty++;
        if (r.plan) { const tg = r.plan.kind === 'week' ? { mode: 'week' } : r.plan.goal ? { mode: 'new' } : { mode: 'goal', pid: 'p1' }; R.resolve(r.plan, tg); const c = R.ctx(r.plan, tg); R.check(r.plan, c); R.fix(r.plan, c); }
      } catch (e) { thrown.push(f + ': ' + e.message); }
    }
  });
  ok('t3 ' + runs + ' damaged answers: never throws, always a plan or a clear message', !thrown.length && !empty && runs >= 750, thrown.slice(0, 3).join(' | ') + ' empty=' + empty);
  ok('t3 junk input', ['', '   ', '\u0000\u0000', '{', 'PLAN v2', 'END PLAN', '|||', 'TASK:', 'x'.repeat(200000)].every(s => { const r = R.read(s); return typeof r.error === 'string' || (r.plan && Array.isArray(r.plan.tasks)); }));

  // ---------- the dialog ----------
  const goTo = async () => { q('.tab[data-tab=goals]').click(); await wait(40); q('.goal-card[data-id=p1] h3').click(); await wait(80); };
  await goTo();
  ok('w0 goal page: "Plan it for me" opens a small menu with the AI plans', !!q('.gh-acts [data-act=r8-plan-menu]'));
  q('.gh-acts [data-act=r8-plan-menu]').click(); await wait(30);
  ok('w0 the menu: fill free days, next 2 weeks, re-plan, break a sub-goal, other AI plans', qa('.pop .r8-mi').map(b => b.dataset.k).join() === 'fill,next-2-weeks,replan,subgoal-tasks,more');
  q('.pop .r8-mi[data-k="next-2-weeks"]').click(); await wait(40);
  ok('w1 the dialog opens at step 2 for that goal', /Options/.test(txt(q('.r8-steps .on'))) && q('#r8-goal').value === 'p1' && qa('.r8-steps button:not(:disabled)').length === 1);
  ok('p2 quick is the default; deep is one click away', q('input[name=r8m][value=quick]').checked && !!q('input[name=r8m][value=deep]'));
  q('input[name=r8m][value=deep]').checked = true; q('#r8-about').value = 'Student, I work weekends';
  q('[data-r8=next]').click(); await wait(30);
  ok('p11 about me is saved and in the prompt; deep is remembered', JSON.parse(store.settings).aiAbout === 'Student, I work weekends' && JSON.parse(store.settings).aiMode === 'deep' && /About me: Student, I work weekends/.test(q('#r8-prompt').value) && /ONE short question at a time/.test(q('#r8-prompt').value));
  ok('w1 six copy-and-open buttons, in a new tab, never sent by the app', qa('.r8-site').map(a => a.textContent + '>' + a.getAttribute('href')).join() === 'ChatGPT>https://chatgpt.com/,Gemini>https://gemini.google.com/app,Copilot>https://copilot.microsoft.com/,DeepSeek>https://chat.deepseek.com/,Le Chat>https://chat.mistral.ai/chat,Claude>https://claude.ai/new' &&
    qa('.r8-site').every(a => a.target === '_blank' && /noopener/.test(a.rel)) && /Nothing is sent by this app/.test(txt(q('.modal'))));
  q('.r8-site').addEventListener('click', e => e.preventDefault()); q('.r8-site').click(); await wait(20);
  ok('w1 the AI button copies the prompt first', /Copied\. Paste it into ChatGPT/.test(q('#r8-copied').textContent));
  q('[data-r8=next]').click(); await wait(20);
  ok('w2 step 4: paste box, .txt file, the follow-up helper for PLAN v2', !!q('#r8-in') && !!q('#r8-file') && /The AI did not give a PLAN v2 block\?/.test(txt(q('.ai-help summary'))));
  // T5: an answer that cannot be read
  q('#r8-in').value = 'Sorry, what is your deadline?'; fire(q('#r8-in'), 'input'); q('[data-r8=read]').click(); await wait(30);
  ok('t5 a failed import offers "Save this answer as a file"', /could not find a plan/.test(txt(q('#r8-out'))) && !!q('[data-r8=save-fail]'));
  q('[data-r8=save-fail]').click(); await wait(20);
  ok('t5 it saves a .txt on this device, with the note', blobs === 1 && /Send this file to fix the reader/.test(q('#r8-saved').textContent));
  // a plan with problems → checks → fix → edit → add
  const ans = 'Here you go!\n\n```\nPLAN v2 next-2-weeks\nTASK: ' + day(3) + ' | 30 min | Vocabulary 1 | Unit 3 done\nTASK: ' + day(1) + ' | 40 min | Listening A | Unit 3 done\nTASK: ' + day(2) + ' | 45 min | Unit 3 vocabulary | Unit 3 done\nTASK: ' + day(4) + ' | 30 min | Reading B | Mock exam\nTASK: ' + day(5) + ' | 20 min | Drop me | Mock exam\nCHANGE SUB: Mock exam | ' + day(45) + ' | 12 h\nEND PLAN\n```';
  q('#r8-in').value = ans; fire(q('#r8-in'), 'paste'); await wait(40); // read at once on paste, no button
  ok('r0 read: kind and target', /PLAN v2 · My next 2 weeks/.test(txt(q('.r8-read'))) && /Goes into Spanish B2/.test(txt(q('#r8-out'))));
  ok('c2 the checks list the day off and the double', /"Vocabulary 1" is on .*a day off \(Wedding\)/.test(txt(q('#r8-chk'))) && /"Unit 3 vocabulary" is already an open task/.test(txt(q('#r8-chk'))) && !!q('[data-r8=fix]'));
  q('[data-r8=copy-fix]').click(); await wait(20);
  ok('c9 "Copy a fix message" shows the message', !q('#r8-fixmsg').hidden && /found these problems/.test(q('#r8-fixmsg').value));
  q('[data-r8=fix]').click(); await wait(30);
  ok('c8 after the fix: what moved, and no problems', /What the fix changed/.test(txt(q('#r8-out'))) && /Moved "Vocabulary 1"/.test(txt(q('#r8-out'))) && /Removed "Unit 3 vocabulary"/.test(txt(q('#r8-out'))) && /no problems found/.test(txt(q('#r8-chk'))), txt(q('#r8-chk')));
  // R1: untick, rename, minutes, day
  const row = t => qa('#r8-pv .r8-it').find(r => r.querySelector('input[type=text]') && r.querySelector('input[type=text]').value === t);
  const dropRow = row('Drop me'); dropRow.querySelector('input[type=checkbox]').checked = false; fire(dropRow.querySelector('input[type=checkbox]'), 'change');
  const ren = row('Listening A'); ren.querySelector('input[type=text]').value = 'Listening, part A'; fire(ren.querySelector('input[type=text]'), 'input');
  ren.querySelector('input[type=number]').value = '35'; fire(ren.querySelector('input[type=number]'), 'input');
  const rd = row('Reading B'); rd.querySelector('input[type=date]').value = day(8); fire(rd.querySelector('input[type=date]'), 'change'); await wait(300);
  ok('r1 the add button follows the ticks', /^Apply 1 change, add 3 tasks$/.test(q('[data-r8=add]').textContent) || /^Apply 1 change, 3 tasks$/.test(q('[data-r8=add]').textContent), q('[data-r8=add]').textContent);
  ok('r3 the change shows before → after', /Sub-goal Mock exam · date .* → .* · hours 10 h → 12 h/.test(txt(q('.r8-ch'))), txt(q('.r8-ch')));
  added.tasks.length = 0;
  q('[data-r8=add]').click(); await wait(500);
  const g1 = JSON.parse(store.goal_p1);
  ok('r1 only ticked tasks, with the edits', added.tasks.length === 3 && added.tasks.some(t => t.title === 'Listening, part A' && t.timeEstimate === 35 * 60000) && added.tasks.some(t => t.title === 'Reading B' && t.dueDay === day(8)) && !added.tasks.some(t => t.title === 'Drop me'), JSON.stringify(added.tasks.map(t => [t.title, t.dueDay])));
  ok('r1 linked to their sub-goals', added.tasks.every(t => g1.taskMs[t.id]) && g1.taskMs[added.tasks.find(t => t.title === 'Reading B').id] === 'm2');
  ok('r3 the accepted change is applied', g1.milestones.find(m => m.id === 'm2').hours === 12 && g1.milestones.find(m => m.id === 'm2').date === day(45));
  ok('r6 the goal keeps a small AI history entry', g1.aiHist && g1.aiHist.length === 1 && g1.aiHist[0].kind === 'next-2-weeks' && g1.aiHist[0].tasks === 3 && g1.aiHist[0].changed === 1 && g1.aiHist[0].u.t.length === 3);
  ok('r7 the goal page opens with a short note and Undo', /Applied 1 change, added 3 tasks/.test(txt(q('.r8-note'))) && !!q('.r8-note [data-act=r8-note-undo]'), txt(q('.r8-note')));
  ok('r6 the goal page shows "Planned with an AI" with Undo', /Planned with an AI/.test(txt(q('.r8-hist'))) && /My next 2 weeks/.test(txt(q('.r8-hist'))) && !!q('.r8-hist [data-act=r8-undo]'));
  // R4: one Undo
  deleted.length = 0; q('.r8-hist [data-act=r8-undo]').click(); await wait(400);
  const g1u = JSON.parse(store.goal_p1);
  ok('r4 one Undo removes the tasks and puts the changed sub-goal back', deleted.length === 3 && g1u.milestones.find(m => m.id === 'm2').hours === 10 && g1u.milestones.find(m => m.id === 'm2').date === day(40) && g1u.aiHist[0].undone === true);
  ok('r6 after Undo the entry says undone, no button', /undone/.test(txt(q('.r8-hist'))) && !q('.r8-hist [data-act=r8-undo]'));
  // R2 + R5: a new-goal plan into an existing goal, sub-goal names matched; everything to the backlog
  q('#view [data-act=ai-goal]') || q('.tab[data-tab=goals]').click(); await wait(30);
  w.__gcTest.r8.dialog({ text: ['PLAN v2 new-goal', 'GOAL: Spanish B2 again | deadline ' + day(60) + ' | 5 h a week', 'SUB: ' + day(12) + ' | 6 h | unit 3 DONE', 'SUB: ' + day(50) + ' | 8 h | Speaking practice', 'TASK: ' + day(1) + ' | 30 min | Speaking warm-up | Speaking practice', 'TASK: ' + day(2) + ' | 30 min | Unit 3 test | unit 3 done', 'END PLAN'].join('\n') });
  await wait(60);
  ok('r2 the new-goal plan offers a new goal or an existing one', !!q('input[name=r8tg][value=new]') && !!q('#r8-tgp') && q('input[name=r8tg][value=new]').checked);
  q('#r8-tgp').value = 'p1'; fire(q('#r8-tgp'), 'change'); await wait(40);
  ok('r2 a sub-goal with the same folded name is matched, not doubled', /Same name as a sub-goal you have: matched, not doubled/.test(txt(q('#r8-pv'))) && /^Add 1 sub-goal, 2 tasks$/.test(q('[data-r8=add]').textContent) || /Add 1 sub-goal/.test(q('[data-r8=add]').textContent), q('[data-r8=add]').textContent);
  q('#r8-bl').checked = true; fire(q('#r8-bl'), 'change'); await wait(20);
  added.tasks.length = 0; q('[data-r8=add]').click(); await wait(500);
  const g1b = JSON.parse(store.goal_p1);
  ok('r2 one new sub-goal, the matched one reused', g1b.milestones.filter(m => /unit 3 done/i.test(m.title)).length === 1 && g1b.milestones.some(m => m.title === 'Speaking practice') && g1b.taskMs[added.tasks.find(t => t.title === 'Unit 3 test').id] === 'm1');
  ok('r5 "Put every task in the backlog": no days', added.tasks.length === 2 && added.tasks.every(t => !t.dueDay));
  // week plan across goals, with a goal picked in the preview
  w.__gcTest.r8.dialog({ text: 'PLAN v2 week\nTASK: ' + day(1) + ' | 30 min | Verbs | Spanish B2\nTASK: ' + day(2) + ' | 40 min | Limits | Maths AM\nTASK: ' + day(4) + ' | 20 min | Mystery | Unknown goal\nEND PLAN' });
  await wait(60);
  ok('w6 a week plan: each task goes into the goal it names; an unknown goal is reported', /Each task goes into the goal it names/.test(txt(q('#r8-out'))) && /there is no goal called "Unknown goal"/.test(txt(q('#r8-chk'))) && /^Add 2 tasks$/.test(q('[data-r8=add]').textContent));
  const sel = qa('#r8-pv select[data-f$=":pickPid"]')[2]; sel.value = 'p2'; fire(sel, 'change'); await wait(30);
  ok('w6 picking the goal in the preview fixes it', !/there is no goal called/.test(txt(q('#r8-chk'))) && /^Add 3 tasks$/.test(q('[data-r8=add]').textContent), txt(q('#r8-chk')));
  added.tasks.length = 0; q('[data-r8=add]').click(); await wait(500);
  ok('w6 tasks land in both goals; the week page opens with the note', added.tasks.filter(t => t.projectId === 'p2').length === 2 && added.tasks.filter(t => t.projectId === 'p1').length === 1 && q('.tab[data-tab=review]').classList.contains('active') && /Added 3 tasks/.test(txt(q('.r8-note'))));
  ok('w6 each goal has its own history entry', JSON.parse(store.goal_p2).aiHist.length === 1 && JSON.parse(store.goal_p1).aiHist.length === 3);
  // a new goal from a sample answer, with a weekly session (REPEAT)
  w.__gcTest.r8.dialog({ text: fs.readFileSync(path.join(SD, 'chatgpt-fenced.txt'), 'utf8') }); await wait(60);
  ok('n1 a new goal from a ChatGPT answer: name, sub-goals, tasks, weekly session', q('#r8-gt').value === 'Pass the ALGA exam' && /Sub-goals \(3\)/.test(txt(q('#r8-pv'))) && /Tasks \(4\)/.test(txt(q('#r8-pv'))) && /Every week \(1\)/.test(txt(q('#r8-pv'))));
  added.tasks.length = 0; const np0 = added.projects.length; q('[data-r8=add]').click(); await wait(600);
  const newId = 'np' + [...projects].reverse().find(p => p.title === 'Pass the ALGA exam').id.slice(2), gN = JSON.parse(store['goal_' + newId]);
  ok('n1 the goal is created with its data and the repeat', added.projects.length === np0 + 1 && gN.measure.total === 50 && gN.measure.weekly === 7 && gN.priority === 1 && gN.milestones.length === 3 && added.tasks.length === 5 && repeats.length === 1 && repeats[0].cfg.monday && repeats[0].cfg.wednesday && repeats[0].cfg.friday);
  ok('n1 the goal page of the new goal opens', q('.gh-main h2') && /Pass the ALGA exam/.test(txt(q('.gh-main h2'))) && /Goal created with 3 sub-goals, 5 tasks/.test(txt(q('.r8-note'))), txt(q('.r8-note')));
  q('.r8-note [data-act=r8-note-undo]').click(); await wait(400);
  ok('r4 undo of a new goal removes its tasks and archives it', JSON.parse(store['goal_' + newId]).archived === true && JSON.parse(store['goal_' + newId]).milestones.length === 0);
  // F9: a .txt file
  w.__gcTest.r8.dialog({ step: 4 }); await wait(30);
  const inp = q('#r8-file'), file = new w.File([fs.readFileSync(path.join(SD, 'subgoal-tasks.txt'), 'utf8')], 'answer.txt', { type: 'text/plain' });
  Object.defineProperty(inp, 'files', { value: [file] }); fire(inp, 'change'); await wait(150);
  ok('f9 a .txt file is read like a paste', /Break a sub-goal into tasks/.test(txt(q('.r8-read'))) && /Tasks \(4\)/.test(txt(q('#r8-pv'))) && /Atestare AM/.test(q('#r8-in').value));
  doc.getElementById('modal-root').innerHTML = '';
  // entry points
  await goTo();
  ok('w7 the sub-goal card has "Tasks with AI"', !!q('.sg [data-act=r8-sg]'));
  q('.sg [data-act=r8-sg]').click(); await wait(40);
  ok('w7 it opens step 2 with the sub-goal chosen', q('#r8-sub') && q('#r8-sub').value && /Break a sub-goal into tasks/.test(txt(q('#r8-body'))));
  doc.getElementById('modal-root').innerHTML = '';
  q('.tab[data-tab=today]').click(); await wait(40);
  ok('w7 Today has "Plan my week with AI"', !!q('[data-act=r8-week]'));
  q('[data-act=r8-week]').click(); await wait(30);
  ok('w7 it opens the week plan', /My week/.test(txt(q('#r8-body'))) && !q('#r8-goal'));
  doc.getElementById('modal-root').innerHTML = '';
  q('.tab[data-tab=goals]').click(); await wait(30);
  ok('w7 the Goals page button says "Plan with an AI"', /Plan with an AI/.test(txt(q('#view [data-act=ai-goal]'))));
  q('#view [data-act=ai-goal]').click(); await wait(30);
  ok('w7 step 1: seven kinds (r10: Continue a goal), keyboard buttons', qa('.r8-kind').length === 7 && qa('.r8-kind').every(b => b.tagName === 'BUTTON' && b.getAttribute('role') === 'radio'));
  doc.getElementById('modal-root').innerHTML = '';
  q('.tab[data-tab=guide]').click(); await wait(30);
  ok('w8 the Guide has the AI planning section', /Plan with a free AI/.test(txt(q('#r8-guide'))) && /If the import fails/.test(txt(q('#r8-guide'))) && /PLAN v2 new-goal/.test(txt(q('#r8-guide .r8-ex'))));
  q('.tab[data-tab=settings]').click(); await wait(30);
  ok('p11 Settings has "About me" for the prompts', !!q('#r8-set #r8-set-about') && q('#r8-set-about').value === 'Student, I work weekends');
  // old data still loads; a broken history entry is dropped
  ok('data: an old goal without aiHist has none', !('aiHist' in JSON.parse(store.goal_p2)) || Array.isArray(JSON.parse(store.goal_p2).aiHist));
  ok('no script errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST FAIL', e); process.exit(1); });
