// Brain dump v2: one dialog, every line to the right goal (parseQuick chips, Inbox matcher, sub-goals), quick day choices,
// autopilot placement in the round 14 preview, duplicates, guessed times, dictation (feature-detected), clean pasting,
// "?" notes and "!" priority, one toast with Undo, open from B / Day menu / Close the day / ?dump=1, draft, Tab indent.
// usage: node braindump2-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const ld = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return ld(x); };
const M = 60000, T0 = day(0), T1 = day(1);
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 30 * M, timeSpent: 0, isDone: false, projectId: 'es', tagIds: [], subTaskIds: [], created: 1 }, o);
const P = (id, title, c) => ({ id, title, theme: { primary: c || '#3f51b5' } });
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, P('es', 'Spanish B1', '#e91e63'), P('ma', 'Maths exam', '#3f51b5'), P('job', 'Second job', '#009688')];
const baseTasks = () => [
  T('o1', 'Grammar unit 4', { projectId: 'es' }),
  T('o2', 'Call the bank', { projectId: 'INBOX_PROJECT' }),
  T('d1', 'Listening practice podcast', { projectId: 'es', isDone: true, doneOn: Date.now() - 5 * 86400000, timeSpent: 70 * M }),
  T('d2', 'Listening practice podcast episode', { projectId: 'es', isDone: true, doneOn: Date.now() - 9 * 86400000, timeSpent: 70 * M }),
  T('d3', 'Matrices exercises sheet', { projectId: 'ma', isDone: true, doneOn: Date.now() - 3 * 86400000, timeSpent: 50 * M }),
];
const baseStore = set => ({
  settings: JSON.stringify(Object.assign({ dailyLimitMin: 120, weekendLimitMin: 120, dayLimits: [120, 120, 120, 120, 120, 120, 120], weekStart: 1, lastReviewDay: T0, daysOff: [{ from: T1, to: T1, label: 'Family' }] }, set || {})),
  goal_es: JSON.stringify({ startDay: day(-30), deadline: day(60), short: 'ES', milestones: [{ id: 'm1', title: 'Unit 5 done', date: day(20) }], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 2, notes: 'Old note.' }),
  goal_ma: JSON.stringify({ startDay: day(-30), deadline: day(40), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1 }),
  goal_job: JSON.stringify({ startDay: day(-30), milestones: [], measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 3 }),
});
let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + JSON.stringify(extra) : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function boot(o = {}) {
  const tasks = baseTasks(), store = baseStore(o.set), updates = [], added = [], deleted = [], persisted = [];
  const api = {
    getTasks: async () => tasks.map(t => JSON.parse(JSON.stringify(t))), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: T0, startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { persisted.push(k); store[k] = s; },
    updateTask: async (id, u) => { updates.push([id, JSON.parse(JSON.stringify(u))]); const t = tasks.find(x => x.id === id); if (!t) throw new Error('no task'); Object.assign(t, JSON.parse(JSON.stringify(u))); },
    addTask: async x => { const id = 'n' + (added.length + 1); added.push(Object.assign({ id }, x)); const t = T(id, x.title, { projectId: x.projectId, timeEstimate: x.timeEstimate || 0, dueDay: x.dueDay || null, parentId: x.parentId || null, created: Date.now() }); tasks.push(t); if (x.parentId) { const p = tasks.find(y => y.id === x.parentId); if (p) p.subTaskIds = (p.subTaskIds || []).concat(id); } return id; },
    deleteTask: async id => { deleted.push(id); const i = tasks.findIndex(x => x.id === id); if (i >= 0) { const sub = tasks[i].subTaskIds || []; tasks.splice(i, 1); sub.forEach(s => { const j = tasks.findIndex(x => x.id === s); if (j >= 0) tasks.splice(j, 1); }); } },
    startTracking: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
  };
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; if (o.before) o.before(w); } });
  await wait(700);
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = s => { const e = typeof s === 'string' ? q(s) : s; return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
  const key = (el, k, x = {}) => el.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, x)));
  const type = async (v) => { const ta = q('#bd2-text'); ta.value = v; ta.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(200); };
  const G = id => JSON.parse(store['goal_' + id]);
  return { dom, w, doc, q, qa, txt, key, type, G, tasks, store, updates, added, deleted, persisted, errs, B: w.__gcTest.bd2, api };
}

(async () => {
  // ---------- 7 clean pasting (pure) ----------
  {
    const X = await boot();
    const pasted = ['Re: plan for the week', '', '- Grammar unit 5', '* Vocabulary list 3', '• Read chapter 2', '1. Past paper 2023', '2) Formula sheet', '- [ ] Call the dentist', '- [x] Email the tutor',
      '🎉🎉', '✅ Buy notebook', '[12.03.2026, 10:42] Ana Pop: Bring the notes', '12/03/2026, 10:45 - Ana: Send the slides', '10:47 AM - Book the room', '  - sub step one', '\t- sub step two', '   ', '!!!', '— Last item'].join('\n');
    const c = X.B.clean(pasted).split('\n');
    ok('7 paste: one task per line, bullets/numbers/[ ]/emoji/Re:/timestamps gone, empty and emoji-only lines dropped',
      JSON.stringify(c) === JSON.stringify(['plan for the week', 'Grammar unit 5', 'Vocabulary list 3', 'Read chapter 2', 'Past paper 2023', 'Formula sheet', 'Call the dentist', 'Email the tutor', 'Buy notebook', 'Bring the notes', 'Send the slides', 'Book the room', '    sub step one', '    sub step two', 'Last item']), c);
    ok('7 a time that starts a normal line is kept ("18:00 call Ana" is not a chat stamp)', X.B.line('18:00 call Ana').text === '18:00 call Ana');
    ok('7 a list pasted with one indent starts at the top', X.B.clean('    a\n        b').split('\n').join('|') === 'a|    b');
    // ---------- items: ? notes, ! priority, sub-tasks ----------
    const it = X.B.items('! Call the bank\n? the exam is open book\n    bring a calculator\nGrammar unit 5\n    exercises 1-10\n        deeper step\n?\n');
    ok('8 "!" marks high priority and is removed from the title', it[0].hi && it[0].text === 'Call the bank' && !it[0].note);
    ok('8 "?" is a note; indented lines under a note join the note', it[1].note && it[1].text === 'the exam is open book\nbring a calculator');
    ok('indented lines are sub-tasks; deeper ones are flattened into sub-tasks', it[2].subs.join('|') === 'exercises 1-10|deeper step' && it.length === 3);
    // ---------- Tab helpers ----------
    const r1 = X.B.indent('a\nb\nc', 2, 3, false); ok('Tab indents the line (4 spaces) and keeps the caret', r1.value === 'a\n    b\nc' && r1.start === 6);
    const r2 = X.B.indent('a\n    b', 6, 6, true); ok('Shift+Tab outdents', r2.value === 'a\nb');
    const r3 = X.B.smart('Enter', 'a\n    b', 7, 7); ok('Enter on an indented line keeps the indent', r3 && r3.text === '\n    ');
    X.dom.window.close();
  }

  // ---------- rows: 1 goal per line, 2 chips, 4 duplicates, 5 guessed time ----------
  {
    const X = await boot();
    const rows = X.B.rows({ text: ['Grammar unit 4', 'Spanish vocabulary maine 45m', 'Pay rent', 'Matrices homework #maths la 18', 'Listening practice podcast five', 'Read 20 pages someday', '? exam is open book #spanish', '? random thought'].join('\n') });
    const by = t => rows.find(r => r.title === t);
    ok('4 a line matching an open task of the same goal is flagged and left out by default', by('Grammar unit 4').dup && !by('Grammar unit 4').on && by('Grammar unit 4').pid === 'es', by('Grammar unit 4'));
    const sv = by('Spanish vocabulary');
    ok('1 a goal word finds the goal; 2 "maine 45m" → tomorrow, 45 minutes', sv && sv.pid === 'es' && sv.day === T1 && sv.min === 45 && sv.fixed, sv);
    ok('1 no goal word: Inbox', by('Pay rent').pid === '' && by('Pay rent').on);
    const mh = by('Matrices homework');
    ok('2 #maths picks the goal, "la 18" → 18:00 today', mh && mh.pid === 'ma' && mh.at === '18:00' && mh.day === T0, mh);
    const lp = by('Listening practice podcast five');
    ok('5 no time typed: a guess from similar finished tasks (≈ 1h 10m), used as the estimate', lp && lp.guess && lp.guess.min === 70 && lp.min === 70 && lp.pid === 'es', lp && lp.guess);
    const rd = by('Read 20 pages');
    ok('2 "someday" → no day', rd && rd.day === null);
    ok('8 a "?" line becomes a note on the goal (#spanish)', rows.some(r => r.note && r.pid === 'es' && r.title === 'exam is open book' && r.on));
    ok('8 a note with no goal waits for a goal (not added)', rows.some(r => r.note && !r.pid && !r.on));
    const r2 = X.B.rows({ text: 'Grammar unit 4\nPay rent', ov: { 'grammar unit 4': { dup: true }, 'pay rent': { g: 'es|m1', w: 'week' } } });
    ok('4 "add anyway" ticks the duplicate back in', r2[0].on);
    ok('1 the row choice changes the goal and the sub-goal; 3 This week gives a day this week', r2[1].pid === 'es' && r2[1].ms === 'm1' && r2[1].day >= T0 && r2[1].day <= day(6) && r2[1].day !== T1, r2[1]);
    const r3 = X.B.rows({ text: 'Pay rent', when: 'someday' });
    ok('3 the default When at the top is used for lines without a day', r3[0].day === null && r3[0].w === 'someday');
    // summary text
    ok('9 toast text: today first, then per goal, then Inbox', X.B.summary([{ pid: 'es', day: T0 }, { pid: 'ma', day: T0 }, { pid: 'ma', day: T0 }, { pid: 'es', day: day(3) }, { pid: 'es', day: null }, { pid: '', day: null }, { pid: '', day: day(4) }], 0, 0) === 'Added 7 tasks: 3 for today, 2 for ES, 2 in Inbox.',
      X.B.summary([{ pid: 'es', day: T0 }, { pid: 'ma', day: T0 }, { pid: 'ma', day: T0 }, { pid: 'es', day: day(3) }, { pid: 'es', day: null }, { pid: '', day: null }, { pid: '', day: day(4) }], 0, 0));
    ok('9 one group reads naturally', X.B.summary([{ pid: '', day: null }, { pid: '', day: null }], 1, 0) === 'Added 2 tasks in Inbox and 1 note.');
    X.dom.window.close();
  }

  // ---------- the dialog: open with B, preview, add, toast, Undo ----------
  {
    const X = await boot(), { q, qa, txt, key, type, w, doc } = X;
    key(doc.body, 'b');
    await wait(80);
    ok('10 B opens the brain dump dialog on a plugin page', !!q('.modal.bd2-m') && doc.activeElement === q('#bd2-text'));
    ok('6 no speech API (jsdom): no mic button, nothing shown', !q('[data-bd2="mic"]'));
    ok('the default When sits at the top', !!q('.bd2-top #bd2-when'));
    await type('! Call the plumber\nSpanish vocabulary maine 45m\n    flashcards 20m\n    say them aloud\nGrammar unit 4\nPay rent\n? the exam is open book #spanish');
    const rws = qa('.bd2-r');
    ok('one preview row per task or note (sub-tasks inside their row)', rws.length === 5, rws.length);
    ok('live count on the Add button (tasks + sub-tasks, notes)', txt('[data-bd2="add"]') === 'Add 5 tasks, 1 note', txt('[data-bd2="add"]'));
    const sv = rws.find(r => /Spanish vocabulary/.test(txt(r)));
    ok('2 chips per row: goal · day · duration', sv && sv.querySelector('[data-bd2g]').value === 'es' && /Tomorrow/.test(txt(sv)) && /45m/.test(txt(sv)), sv && txt(sv));
    ok('sub-tasks are listed under their task', sv && sv.querySelectorAll('.bd2-subs li').length === 2);
    const dup = rws.find(r => /Grammar unit 4/.test(txt(r)));
    ok('4 duplicate row says "Already in ES — add anyway?" unticked', dup && dup.classList.contains('off') && /Already in ES — add anyway\?/.test(txt(dup)) && !dup.querySelector('[data-bd2="dup"]').checked);
    const pr = rws.find(r => /Pay rent/.test(txt(r)));
    ok('3 each task row has Today / Tomorrow / This week / Someday', pr && pr.querySelectorAll('[data-bd2w]').length === 4 && pr.querySelector('[data-bd2w="today"]').getAttribute('aria-pressed') === 'true');
    pr.querySelector('[data-bd2w="someday"]').click(); await wait(30);
    const pr2 = qa('.bd2-r').find(r => /Pay rent/.test(txt(r)));
    ok('3 a quick choice changes the row and keeps focus on it', /Someday/.test(txt(pr2.querySelector('.bd2-chips'))) && pr2.querySelector('[data-bd2w="someday"]').classList.contains('on'));
    const sel = pr2.querySelector('[data-bd2g]');
    ok('1 the goal chip lists goals, their sub-goals and Inbox', [...sel.options].map(o => o.value).join(',') === ',es,es|m1,ma,job', [...sel.options].map(o => o.value).join(','));
    sel.value = 'job'; sel.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(30);
    ok('1 picking a goal moves the row there', qa('.bd2-r').find(r => /Pay rent/.test(txt(r))).querySelector('[data-bd2g]').value === 'job');
    ok('the draft is kept on this device while typing', /Pay rent/.test(JSON.parse(w.localStorage.getItem('gcBd2Draft')).text) && JSON.parse(w.localStorage.getItem('gcBd2Draft')).ov['pay rent'].g === 'job');
    // close by accident and come back
    key(q('#bd2-text'), 'Escape'); await wait(30);
    ok('Escape closes; the draft stays', !q('.bd2-m') && !!w.localStorage.getItem('gcBd2Draft'));
    key(doc.body, 'B', { shiftKey: true }); await wait(80);
    ok('reopening (Shift+B, the app\'s key) brings the text and the row choices back', /Call the plumber/.test(q('#bd2-text').value) && qa('.bd2-r').find(r => /Pay rent/.test(txt(r))).querySelector('[data-bd2g]').value === 'job');
    // Tab indents in the box
    const ta = q('#bd2-text'); const pos = ta.value.indexOf('Pay rent'); ta.setSelectionRange(pos, pos);
    key(ta, 'Tab'); await wait(30);
    ok('Tab makes the line a sub-task (old Brain Dump behaviour)', /\n    Pay rent/.test(ta.value) && qa('.bd2-r').length === 4);
    key(ta, 'Tab', { shiftKey: true }); await wait(30);
    ok('Shift+Tab takes it back out', /\nPay rent/.test(ta.value) && qa('.bd2-r').length === 5);
    // Ctrl+Enter adds
    const n0 = X.added.length; X.persisted.length = 0;
    key(ta, 'Enter', { ctrlKey: true }); await wait(600);
    const tops = X.added.slice(n0).filter(a => !a.parentId), subs = X.added.slice(n0).filter(a => a.parentId);
    ok('Ctrl+Enter adds every ticked line (the duplicate stays out)', tops.length === 3 && !tops.some(a => a.title === 'Grammar unit 4'), tops.map(a => a.title));
    const plumber = tops.find(a => a.title === 'Call the plumber');
    ok('8 "!" → the app\'s high priority (3) on the new task', plumber && X.updates.some(u => u[0] === plumber.id && u[1].priority === 3));
    const voc = tops.find(a => a.title === 'Spanish vocabulary');
    ok('2 day and time go to the task (tomorrow, 45 min)', voc && voc.dueDay === T1 && voc.timeEstimate === 45 * M && voc.projectId === 'es');
    ok('sub-tasks are added under their task, with their own time', subs.length === 2 && subs.every(s => s.parentId === voc.id) && subs[0].timeEstimate === 20 * M);
    const rent = tops.find(a => a.title === 'Pay rent');
    ok('the row choices are used (Second job, no day)', rent && rent.projectId === 'job' && !rent.dueDay);
    ok('8 the "?" note is saved in the goal notes (through the safe save path)', X.G('es').notes === 'Old note.\n\nthe exam is open book' && X.persisted.indexOf('goal_es') >= 0);
    ok('the dialog closes and the draft is cleared', !q('.bd2-m') && !w.localStorage.getItem('gcBd2Draft'));
    ok('9 one toast with the summary and Undo', /^Added 3 tasks: 1 for today, 1 for ES, 1 for Second job and 1 note\./.test(txt('.toast span')) && txt('.toast button') === 'Undo', txt('.toast span'));
    q('.toast button').click(); await wait(500);
    ok('9 Undo deletes the created tasks (sub-tasks go with them) and removes the note', [plumber.id, voc.id, rent.id].every(id => X.deleted.indexOf(id) >= 0) && !X.tasks.some(t => t.title === 'flashcards') && X.G('es').notes === 'Old note.', X.G('es').notes);
    ok('no errors', !X.errs.length, X.errs);
    X.dom.window.close();
  }

  // ---------- 3 autopilot placement (round 14 preview), limits and days off ----------
  {
    const X = await boot(), { q, qa, txt, type, w } = X;
    X.B.open(); await wait(60);
    await type('Essay draft 90m\nVocabulary 60m\nMatrices practice 60m\nFixed thing maine 30m');
    const prop = X.B.prop({ text: 'Essay draft 90m\nVocabulary 60m\nMatrices practice 60m\nFixed thing maine 30m' });
    ok('3 the proposal places only lines without a typed day', prop.rows.length === 3 && !prop.rows.some(r => /Fixed/.test(r.newTask.title)));
    ok('3 no task lands on the day off (tomorrow)', prop.rows.every(r => r.to !== T1), prop.rows.map(r => r.to));
    const used = {}; prop.rows.forEach(r => { used[r.to] = (used[r.to] || 0) + r.min; });
    ok('3 days stay within the 120-minute limit', Object.keys(used).every(k => used[k] <= 120), used);
    ok('3 each placement says why', prop.rows.every(r => /needed/.test(r.why)));
    q('[data-bd2="ap"]').click(); await wait(60);
    ok('3 the round 14 preview opens with the new tasks, ticked, nothing created yet', !!q('.modal.r14-pm.bd2-ap') && qa('.r14-rows [data-r14r]').length === 3 && qa('.r14-rows [data-r14r]:checked').length === 3 && X.added.length === 0);
    ok('3 rows read "new → <day>"', qa('.r14-mv').every(e => /^new → /.test(txt(e))));
    q('[data-r14r="2"]').checked = false; q('[data-r14r="2"]').dispatchEvent(new w.Event('change'));
    q('.bd2-ap [data-x]').click(); await wait(60);
    ok('Back returns to the dump with the text', !!q('.bd2-m') && /Essay draft/.test(q('#bd2-text').value));
    q('[data-bd2="ap"]').click(); await wait(60);
    const plan = qa('.r14-rows [data-r14r]').length;
    q('[data-r14r="1"]').checked = false; q('[data-r14r="1"]').dispatchEvent(new w.Event('change'));
    q('.bd2-ap [data-ok]').click(); await wait(600);
    const tops = X.added.filter(a => !a.parentId);
    ok('3 Add creates all lines: ticked ones on their placed day, the unticked one keeps its own choice (today)', plan === 3 && tops.length === 4 && tops.find(a => a.title === 'Essay draft').dueDay === prop.rows[0].to && tops.find(a => a.title === 'Vocabulary').dueDay === T0 && tops.find(a => a.title === 'Fixed thing').dueDay === T1, tops.map(a => [a.title, a.dueDay]));
    ok('3 one Undo for the whole dump', txt('.toast button') === 'Undo');
    ok('no errors', !X.errs.length, X.errs);
    X.dom.window.close();
  }

  // ---------- 7 paste event, 10 Day menu, Close the day, kb list ----------
  {
    const X = await boot(), { q, qa, txt, w, doc } = X;
    const item = q('.r9-menu [data-act="bd2-open"]');
    ok('10 "Brain dump" is the first item of Today\'s Day menu', !!item && item === q('.r9-menu').firstElementChild);
    item.click(); await wait(60);
    ok('10 the Day menu item opens the dialog', !!q('.bd2-m'));
    const ta = q('#bd2-text'), ev = new w.Event('paste', { bubbles: true, cancelable: true });
    ev.clipboardData = { getData: () => '1. First thing\n2. Second thing\n\n🙂\n- [ ] Third thing' };
    ta.dispatchEvent(ev); await wait(40);
    ok('7 pasting a list puts one clean task per line', ta.value === 'First thing\nSecond thing\nThird thing' && qa('.bd2-r').length === 3, ta.value);
    q('[data-bd2="x"]').click(); await wait(30);
    q('[data-act="close-day"]').click(); await wait(60);
    const step = q('.modal .bd2-cd');
    ok('10 Close the day ends with "Empty your head before sleep"', !!step && /Empty your head before sleep/.test(txt(step)) && step.nextElementSibling.classList.contains('btns'));
    step.querySelector('[data-bd2cd]').click(); await wait(60);
    ok('10 its button opens the brain dump', !!q('.bd2-m') && /First thing/.test(q('#bd2-text').value));
    q('[data-bd2="x"]').click(); await wait(60);
    ok('10 closing the dump goes back to Close the day', !!q('.modal .bd2-cd'));
    q('.modal [data-x]').click(); await wait(30);
    key2(doc.body, '?', w); await wait(40);
    ok('the keyboard list names Shift+B', /Shift ?B ?Brain dump/.test(txt('.modal')), txt('.modal'));
    q('.modal [data-x]').click(); await wait(20);
    ok('B does nothing while typing in a box', (() => { const i = q('#ql-text'); if (!i) return true; i.focus(); key2(i, 'b', w); return !q('.bd2-m'); })());
    ok('no errors', !X.errs.length, X.errs);
    X.dom.window.close();
  }

  // ---------- 6 dictation with a speech API; blocked → the button goes away ----------
  {
    let inst = null;
    const X = await boot({ before: w => { w.webkitSpeechRecognition = function () { inst = this; this.start = () => { this.started = true; }; this.stop = () => { this.started = false; if (this.onend) this.onend(); }; }; } });
    const { q, txt } = X;
    X.B.open(); await wait(60);
    ok('6 a speech API: the mic button and the RO/EN toggle show', !!q('[data-bd2="mic"]') && txt('[data-bd2="lang"]') === 'RO');
    q('[data-bd2="lang"]').click();
    ok('6 the toggle switches to English (kept)', txt('[data-bd2="lang"]') === 'EN' && JSON.parse(X.w.localStorage.getItem('gcBd2Prefs')).lang === 'en-US');
    q('[data-bd2="mic"]').click(); await X.w.Promise.resolve();
    ok('6 privacy: the first tap explains the browser speech service and waits for Start', /Google in Chrome, Microsoft in Edge/.test(txt('.bd2-consent')) && !inst);
    q('[data-bd2="mic-no"]').click();
    ok('6 Cancel: nothing starts', !q('.bd2-consent') && !inst);
    q('[data-bd2="mic"]').click(); q('[data-bd2="mic-ok"]').click();
    ok('6 Start is remembered on this device', JSON.parse(X.w.localStorage.getItem('gcBd2Prefs')).micOk === true && !q('.bd2-consent'));
    ok('6 start listens in the chosen language', inst && inst.started && inst.lang === 'en-US' && q('[data-bd2="mic"]').getAttribute('aria-pressed') === 'true');
    inst.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'buy milk tomorrow' }], { isFinal: true }), Object.assign([{ transcript: 'call an' }], { isFinal: false })] }); await wait(40);
    ok('6 each final result becomes a new line', q('#bd2-text').value === 'Buy milk tomorrow' && /call an/.test(txt('#bd2-live')));
    inst.onresult({ resultIndex: 1, results: [null, Object.assign([{ transcript: 'call Ana' }], { isFinal: true })] }); await wait(40);
    ok('6 the next one goes on its own line', q('#bd2-text').value === 'Buy milk tomorrow\nCall Ana');
    inst.onerror({ error: 'not-allowed' });
    ok('6 mic blocked: the button is hidden, nothing else shown', !q('[data-bd2="mic"]') && !q('.bd2-mic'));
    ok('no errors', !X.errs.length, X.errs);
    X.dom.window.close();
    const Y = await boot({ before: w => { w.webkitSpeechRecognition = function () {}; Object.defineProperty(w.document, 'featurePolicy', { value: { allowsFeature: f => f !== 'microphone' } }); } });
    Y.B.open(); await wait(60);
    ok('6 the frame does not allow the microphone: no button', !!Y.q('.bd2-m') && !Y.q('[data-bd2="mic"]'));
    Y.dom.window.close();
  }

  // ---------- 10 the app opens …?tab=today&dump=1 once, then cleans the address ----------
  {
    const pushed = [];
    const parent = { location: { hash: '#/plugins/goals-calendar/index?tab=today&dump=1' }, history: { pushState: (a, b, u) => { pushed.push(u); parent.location.hash = u; } }, dispatchEvent: () => true, PopStateEvent: function () {}, addEventListener: () => {} };
    const X = await boot({ before: w => { try { Object.defineProperty(w, 'parent', { value: parent, configurable: true }); } catch (e) { /* jsdom */ } } });
    await wait(500);
    const hosted = X.w.parent === parent;
    ok('10 ?dump=1 opens the dialog once', !hosted || !!X.q('.bd2-m'));
    ok('10 …and the address is cleaned (dump removed, tab kept)', !hosted || pushed.some(u => u === '#/plugins/goals-calendar/index?tab=today'), pushed);
    if (hosted) { X.q('[data-bd2="x"]').click(); await wait(600); }
    ok('10 it does not open again by itself', !hosted || !X.q('.bd2-m'));
    if (!hosted) console.log('note: jsdom would not take a fake parent window; the address check was skipped');
    X.dom.window.close();
  }

  // ---------- CSS: phone layout and both themes use the theme variables ----------
  ok('phone layout: one column under 720 px (preview below)', /@media \(max-width:720px\)\{\.bd2-grid\{grid-template-columns:1fr\}/.test(html));
  console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
})();
function key2(el, k, w, x = {}) { el.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, x))); }
