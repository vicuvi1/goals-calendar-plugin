// Checks round 5: the "Plan a goal with an AI" prompt (interview, honest maths, marker line, every field the importer
// reads, a valid example, today's date / limits / days off filled in) and the forgiving importer (code fences, text around
// the braces, trailing commas, curly quotes, "1h 30m" minutes, round 4 fields, a plan written only in words), plus the
// preview with an editable name before anything is created.
// usage: node ai-plan-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
let tasks = [T('a', 'Grammar', { dueDay: day(0) })];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } }];
const store = {
  settings: JSON.stringify({ dailyLimitMin: 120, weekendLimitMin: 60, dayLimits: [60, 120, 120, 120, 120, 120, 60], weekStart: 1, daysOff: [{ from: day(3), to: day(4), label: 'Wedding' }, { from: day(-20), to: day(-19), label: 'Old' }] }),
  goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: [], measure: { type: 'hours', total: 40, weekly: 5 } }),
};
const added = { projects: [], tasks: [] };
const mkApi = () => ({
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
  addProject: async p => { const id = 'np' + (added.projects.length + 1); projects.push({ id, title: p.title, theme: {} }); added.projects.push(p); return id; },
  updateProject: async () => {},
  addTask: async t => { const id = 'nt' + (added.tasks.length + 1); tasks.push(T(id, t.title, { projectId: t.projectId, timeEstimate: t.timeEstimate, dueDay: t.dueDay })); added.tasks.push(t); return id; },
  updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id), ch); }, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
});
const boot = async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = mkApi(); w.scrollTo = () => {}; w.print = () => {}; } });
  await new Promise(r => setTimeout(r, 400)); return dom;
};
// a plan written only in words, shaped like the answer an AI gave in Romanian (made-up content)
const prose = [
  'Verdictul: Obiectivul este realist dacă păstrezi ritmul. Ai nevoie de aproximativ 130 de ore, iar până la termen ai în jur de 140 de ore disponibile.',
  '',
  '**Planul tău pe scurt**',
  '* **Obiectiv măsurabil:** 130 de ore de studiu pentru engleză de afaceri până pe ' + day(92),
  '* **Ținta săptămânală:** 10 ore pe săptămână',
  '* **Prioritate:** Mare (High)',
  '',
  '**Cele 4 etape cheie (Milestones):**',
  '1. **Audit și vocabular de bază (' + day(22) + '):** Test de plasare și primele 300 de cuvinte.',
  '2. **Scriere de e-mailuri (' + day(45) + '):** 20 de e-mailuri corectate.',
  '3. Prezentări și ședințe (' + day(70) + '): Trei prezentări înregistrate.',
  '4. Simulare finală (' + day(90) + ')',
  '',
  '**Sarcinile concrete pentru primele două săptămâni:**',
  '* Duminică, ' + day(1) + ' (90 min): Dă un test de plasare online și notează rezultatul.',
  '* Luni, ' + day(2) + ' (1h 30m): Învață 30 de cuvinte din domeniul financiar',
  '* ' + day(5) + ' – Citește un articol din presa de afaceri (1,5 ore)',
  '* Recapitulare vocabular (45 min)',
  '',
  'Spune-mi dacă vrei modificări!',
].join('\n');
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const dom = await boot(); const w = dom.window, doc = w.document; const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ');
  const t = w.__gcTest, P = s => { try { return t.parseAiPlan(s); } catch (e) { return { err: e.message }; } };

  // ---------- the prompt ----------
  const pr = t.aiPrompt(), MARK = t.aiMark;
  ok('p1 the prompt names today with its weekday', pr.indexOf(day(0)) >= 0 && /Today is (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), /.test(pr));
  ok('p1 the daily limits are filled in', /Mon 2h, Tue 2h, Wed 2h, Thu 2h, Fri 2h, Sat 1h, Sun 1h/.test(pr), (pr.match(/most time I can give per day: [^\n]*/) || [''])[0]);
  ok('p1 upcoming days off with their label, not past ones', pr.indexOf(day(3) + ' to ' + day(4) + ' (Wedding)') >= 0 && pr.indexOf('Old') < 0);
  ok('p1 other active goals are named with their weekly hours', /"Spanish B2" \(about 5 h a week\)/.test(pr));
  ok('p1 one question at a time, the interview topics', /ONE question at a time/.test(pr) && /why it matters/i.test(pr) && /deadline/.test(pr) && /starting level/.test(pr) && /each day of the week/.test(pr) && /days I cannot work/.test(pr) && /fixed dates/.test(pr) && /What stopped me before/.test(pr) && /courses, books/.test(pr));
  ok('p1 the honest maths with a 20% buffer and a smaller goal or later deadline', /20% as a buffer/.test(pr) && /80%/.test(pr) && /later deadline/.test(pr) && /smaller goal/.test(pr) && /Do not just agree/.test(pr));
  ok('p1 sub-goals with dates and hours, weekly rhythm, small first tasks starting today', /sub-goals in order, each with a date/.test(pr) && /weekly rhythm/i.test(pr) && /first two or three tasks small/.test(pr) && /first one on today/.test(pr));
  ok('p1 the marker line is at the top, in step 4, in the example and at the end', pr.split(MARK).length - 1 >= 4 && pr.indexOf(MARK) < pr.indexOf('STEP 1') && pr.lastIndexOf(MARK) > pr.indexOf('Example of a correct final answer'));
  ok('p1 nothing after the code block; add it if missing', /Write NOTHING after the code block/.test(pr) && /If you are about to end your answer without the code block, add it/.test(pr));
  ok('p1 every field the importer reads is described', ['"title"', '"why"', '"deadline"', '"start"', '"ongoing"', '"category"', '"priority"', '"measure.type"', '"measure.start"', '"measure2"', '"weekTimes"', '"hours"', '"weight"', '"count"', '"note"', '"minutes"', '"day"', '"milestone"', '"parts"'].every(k => pr.indexOf(k) >= 0));
  ok('p1 language rule: my language, JSON keys in English', /language I write in/.test(pr) && /JSON key/.test(pr) && /in English/.test(pr));
  const exBlock = pr.slice(pr.indexOf('Example of a correct final answer'));
  const ex = P(exBlock);
  ok('p1 the example in the prompt is valid and imports', !ex.err && ex.title === 'Pass the B2 English exam' && ex.milestones.length === 3 && ex.tasks.length === 3 && ex.tasks[0].day === day(0) && ex.milestones[0].hours === 25, JSON.stringify(ex).slice(0, 300));
  ok('p1 the example dates are in the future and before its deadline', ex.deadline === day(120) && ex.milestones.every(m => m.date > day(0) && m.date <= ex.deadline));
  ok('p1 follow-up message asks for the marker and one json block', /COPY THIS INTO THE APP:/.test(t.aiFollow) && /```json code block/.test(t.aiFollow));

  // ---------- the importer ----------
  const full = 'Super, here is your plan!\n\nVerdict: realistic.\n\n' + MARK + '\n```json\n{\n  "title": "Half marathon",\n  "why": "Feel strong",\n  "deadline": "' + day(100) + '",\n  "start": "' + day(0) + '",\n  "category": "Health",\n  "priority": "medium",\n' +
    '  "measure": { "type": "hours", "total": 60, "unit": "", "weekly": 4, "start": 5, },\n  "measure2": { "type": "count", "total": 300, "unit": "km", "weekly": 20 },\n  "weekTimes": { "n": 3, "title": "Run", "minutes": 40 },\n' +
    '  "milestones": [\n    { "title": "10 km", "date": "' + day(30) + '", "hours": 15, "note": "without stopping", "weight": 2, "count": { "total": 80, "unit": "km" } },\n    { "title": "Race", "date": "' + day(100) + '" },\n  ],\n' +
    '  "tasks": [\n    { "title": "Buy shoes", "minutes": "30 min", "day": "' + day(0) + '", "milestone": "10 km" },\n    { "title": "Long run", "minutes": "1h 30m", "day": "' + day(2) + '", "milestone": "10 KM" },\n    { "title": "Stretch", "minutes": "1,5 ore", "day": "", "milestone": "" },\n    { "title": "Old one", "minutes": 20, "day": "2001-01-01" },\n  ],\n}\n```\nGood luck! Tell me how it goes.';
  const a = P(full);
  ok('i1 the whole answer with text around and trailing commas is read', !a.err && a.title === 'Half marathon' && a.category === 'Health' && a.priority === 2, JSON.stringify(a).slice(0, 200));
  ok('i1 measure with a starting value', a.measure && a.measure.type === 'hours' && a.measure.total === 60 && a.measure.weekly === 4 && a.measure.start === 5);
  ok('i1 second measure and times a week', a.measure2 && a.measure2.type === 'count' && a.measure2.unit === 'km' && a.measure2.total === 300 && a.weekTimes && a.weekTimes.n === 3 && a.weekTimes.minutes === 40);
  const m0 = a.milestones[0];
  ok('i1 sub-goal hours, weight, counter and note', m0.hours === 15 && m0.weight === 2 && m0.count.total === 80 && m0.count.unit === 'km' && m0.note === 'without stopping' && !('weight' in a.milestones[1]));
  ok('i1 minutes as words: "30 min", "1h 30m", "1,5 ore"', a.tasks[0].minutes === 30 && a.tasks[1].minutes === 90 && a.tasks[2].minutes === 90, a.tasks.map(x => x.minutes).join());
  ok('i1 sub-goal matched without caring about case; a past day goes to the backlog', a.tasks[1].ms === m0.id && a.tasks[3].day === '' && a.tasks[2].ms === '');
  ok('i1 start day kept', a.startDay === day(0));
  const two = 'Example:\n```json\n{"title":"Example goal","tasks":[]}\n```\nAnd the real one:\n```json\n{"title":"Real goal","measure":{"type":"parts"},"milestones":[{"title":"A"}]}\n```';
  const b = P(two);
  ok('i2 with two code blocks the last one wins; type "parts" is accepted with total 0', b.title === 'Real goal' && b.measure.type === 'parts' && b.measure.total === 0, JSON.stringify(b));
  const c = P('```\n// the plan\n{“title”: “Spaniolă”, "tasks": [{"title": "Unit 1", "duration": "45"}]}\n```');
  ok('i3 curly quotes, a comment line, a fence without "json", "duration" for minutes', c.title === 'Spaniolă' && c.tasks[0].minutes === 45, JSON.stringify(c));
  const cutOff = P(MARK + '\n```json\n{"title": "X", "tasks": [{"title": "a", "minutes": 3');
  ok('i4 a cut-off plan says it is damaged', !!cutOff.err && /damaged or cut off/.test(cutOff.err), JSON.stringify(cutOff));
  const none = P('Hello, how are you?');
  ok('i4 no plan at all points to the code block helper', !!none.err && /did not give a code block/.test(none.err));
  ok('i5 aiDurMin', [[45, 45], ['45', 45], ['90 min', 90], ['1h 30m', 90], ['1h30', 90], ['1.5 h', 90], ['1,5 ore', 90], ['2 ore', 120], ['1 oră și 30 de minute', 90], ['1:15', 75], ['', 0], ['lots', 0]].every(([v, e]) => t.aiDurMin(v) === e),
    [[45], ['1h30'], ['1 oră și 30 de minute']].map(([v]) => v + '=' + t.aiDurMin(v)).join(' '));

  // ---------- a plan written only in words ----------
  const p = P(prose);
  ok('r1 a prose plan is read (no JSON)', !p.err && p.prose === true, JSON.stringify(p).slice(0, 200));
  ok('r1 goal line: title without the date, 130 hours, deadline', p.title === '130 de ore de studiu pentru engleză de afaceri' && p.measure.type === 'hours' && p.measure.total === 130 && p.deadline === day(92), JSON.stringify([p.title, p.measure, p.deadline]));
  ok('r1 weekly target 10 h and high priority', p.measure.weekly === 10 && p.priority === 1);
  ok('r1 four sub-goals with dates and notes', p.milestones.length === 4 && p.milestones[0].title === 'Audit și vocabular de bază' && p.milestones[0].date === day(22) && /300 de cuvinte/.test(p.milestones[0].note) && p.milestones[3].title === 'Simulare finală' && !p.milestones[3].note, JSON.stringify(p.milestones));
  ok('r1 four tasks: three dated with minutes, one for the backlog', p.tasks.length === 4 && p.tasks[0].day === day(1) && p.tasks[0].minutes === 90 && p.tasks[1].minutes === 90 && p.tasks[2].day === day(5) && p.tasks[2].minutes === 90 && p.tasks[3].day === '' && p.tasks[3].minutes === 45, JSON.stringify(p.tasks));
  ok('r1 task titles are clean', p.tasks[0].title === 'Dă un test de plasare online și notează rezultatul' && p.tasks[2].title === 'Citește un articol din presa de afaceri' && p.tasks[3].title === 'Recapitulare vocabular', p.tasks.map(x => x.title).join(' | '));
  ok('r1 dated tasks go to the first sub-goal ahead of them', p.tasks[0].ms === p.milestones[0].id && p.tasks[3].ms === '');
  const en = P('Goal: Run 5 km by ' + day(40) + '\nWeekly target: 3 hours a week\nPriority: low\nMilestones:\n1. 2 km without stopping (' + day(10) + ')\nTasks for the first two weeks:\n- Monday, ' + day(1) + ' (20 min): Walk and jog\n');
  ok('r2 the same in English', en.title === 'Run 5 km' && en.deadline === day(40) && en.measure.weekly === 3 && en.priority === 3 && en.milestones.length === 1 && en.tasks.length === 1 && en.tasks[0].minutes === 20 && en.tasks[0].day === day(1), JSON.stringify(en).slice(0, 300));

  // ---------- preview warnings ----------
  const heavy = P('{"title":"Big","deadline":"' + day(20) + '","measure":{"type":"hours","total":200},"tasks":[{"title":"Long","minutes":300,"day":"' + day(1) + '"},{"title":"Party","minutes":30,"day":"' + day(3) + '"},{"title":"Late","minutes":30,"day":"' + day(30) + '"}]}');
  const pv = t.aiPreviewHtml(heavy);
  ok('v1 preview warns: over the limit, day off, after the deadline, too many hours a week', /More than your limit on/.test(pv) && /Tasks on a day off/.test(pv) && /after the deadline/.test(pv) && /It needs about 70 h a week/.test(pv), pv.replace(/<[^>]+>/g, ' ').slice(0, 600));

  // ---------- the dialog ----------
  q('.tab[data-tab=guide]').click(); await wait(40);
  q('#view [data-act=ai-goal]').click(); await wait(40);
  ok('d1 the dialog shows the prompt with the marker', q('#ai-prompt') && q('#ai-prompt').value.indexOf(MARK) >= 0);
  ok('d1 it explains what to copy back', /Copy the whole last answer of the AI, or just the block under "COPY THIS INTO THE APP:"/.test(txt(q('.modal'))));
  ok('d1 "The AI did not give a code block?" has the follow-up message and a copy button', /The AI did not give a code block\?/.test(txt(q('.ai-help summary'))) && q('#ai-follow').value === t.aiFollow && !!q('[data-copy2]'));
  q('#ai-in').value = prose; q('#ai-in').dispatchEvent(new w.Event('input', { bubbles: true }));
  q('[data-check]').click(); await wait(30);
  ok('d2 the preview lists what will be created, with an editable name', !!q('#ai-title') && q('#ai-title').value === p.title && /4 sub-goals/.test(txt(q('#ai-prev'))) && /4 tasks \(3 on a day, 1 to the backlog\)/.test(txt(q('#ai-prev'))), txt(q('#ai-prev')).slice(0, 300));
  ok('d2 it says the plan was read from text', /read from the AI's text/.test(txt(q('#ai-prev'))));
  ok('d2 the button now creates the goal', q('[data-check]').textContent === 'Create this goal');
  q('#ai-title').value = 'Business English'; q('[data-check]').click(); await wait(400);
  ok('d3 the goal is created with the name typed in the preview', added.projects.length === 1 && added.projects[0].title === 'Business English');
  const ng = JSON.parse(store.goal_np1 || '{}');
  ok('d3 its data: 130 h, 10 a week, deadline, four sub-goals', ng.measure && ng.measure.type === 'hours' && ng.measure.total === 130 && ng.measure.weekly === 10 && ng.deadline === day(92) && ng.milestones.length === 4 && ng.priority === 1, JSON.stringify(ng).slice(0, 300));
  ok('d3 four tasks with their minutes and days', added.tasks.length === 4 && added.tasks[0].timeEstimate === 90 * 60000 && added.tasks[0].dueDay === day(1) && !added.tasks[3].dueDay, JSON.stringify(added.tasks.map(x => [x.timeEstimate, x.dueDay])));
  ok('d3 the first task is linked to the first sub-goal', ng.taskMs && ng.taskMs.nt1 === ng.milestones[0].id, JSON.stringify(ng.taskMs));
  // a JSON plan with round 4 fields is saved with them
  q('.tab[data-tab=guide]').click(); await wait(40); q('#view [data-act=ai-goal]').click(); await wait(40);
  q('#ai-in').value = full; q('#ai-in').dispatchEvent(new w.Event('input', { bubbles: true })); q('[data-check]').click(); await wait(30);
  ok('d4 preview shows the second measure and the times a week', /Also counting: 300 km/.test(txt(q('#ai-prev'))) && /Every week: Run 3 times, 40m each/.test(txt(q('#ai-prev'))) && /5 already done/.test(txt(q('#ai-prev'))), txt(q('#ai-prev')).slice(0, 400));
  q('[data-check]').click(); await wait(400);
  const g2 = JSON.parse(store.goal_np2 || '{}');
  ok('d4 saved with start value, second measure, times a week and sub-goal targets', g2.measure && g2.measure.start === 5 && g2.measure2 && g2.measure2.unit === 'km' && g2.weekTimes && g2.weekTimes.n === 3 && g2.milestones[0].hours === 15 && g2.milestones[0].weight === 2 && g2.milestones[0].count.total === 80 && g2.startDay === day(0) && g2.category === 'Health', JSON.stringify(g2).slice(0, 400));
  ok('no script errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST FAIL', e); process.exit(1); });
