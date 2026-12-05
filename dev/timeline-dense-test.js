// Round 18: the goal timeline with many sub-goals (groups, 2 label rows, scales, List, stages, Today).
// usage: node timeline-dense-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [T('a', 'TP: repetă temele', { dueDay: day(0) }), T('b', 'TP: subiect vechi', { dueDay: day(1) }), T('c', 'Engleza: prezentarea', { dueDay: day(2) })];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Trec restul examenelor', theme: {} }, { id: 'p3', title: 'Three', theme: {} },
  { id: 'p5', title: 'Five', theme: {} }, { id: 'po', title: 'Ongoing', theme: {} }, { id: 'pl', title: 'Late', theme: {} }];
// the owner's goal: 12 sub-goals, 8 of them in the next week, deadline in 53 days
const M = (id, title, n, o) => Object.assign({ id, title, date: day(n) }, o || {});
const owner = [M('f1', 'Atestare ED.Fizica', -2, { done: day(-2) }), M('f2', 'Atestare TP', 1), M('f3', 'Atestare Engleza', 2), M('f4', 'Atestare Criptografie', 3), M('f5', 'Atestare ALGA', 3, { hours: 4 }),
  M('f6', 'Atestare PC', 4), M('f7', 'Atestare Etica', 9), M('f8', 'Atestări terminate', 10), M('f9', 'Examene Engleza și ESU', 17), M('f10', 'Examen Tehnici de programare', 45), M('f11', 'Examen Criptografie', 50), M('f12', 'Examen Programarea calculatoarelor', 53)];
const store = {
  settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1 }),
  goal_p1: JSON.stringify({ deadline: day(53), startDay: day(-4), milestones: owner, taskMs: { a: 'f2', b: 'f2', c: 'f3' }, measure: { type: 'tasks', total: 0 }, priority: 2 }),
  goal_p3: JSON.stringify({ deadline: day(20), startDay: day(-6), milestones: [M('t1', 'CV gata', -3, { done: day(-3) }), M('t2', 'Primele 10 aplicații', 5), M('t3', 'Interviu de probă', 14)], measure: { type: 'count', total: 30 } }),
  goal_p5: JSON.stringify({ deadline: day(80), startDay: day(-10), milestones: [M('s1', 'A', 5), M('s2', 'B', 15), M('s3', 'C', 25), M('s4', 'D', 35), M('s5', 'E', 45), M('s6', 'F', 60)], tlStages: { s3: 'Practice tests' }, measure: { type: 'hours', total: 40 } }),
  goal_po: JSON.stringify({ ongoing: true, startDay: day(-30), milestones: [1, 2, 3, 4, 5, 6].map(i => M('o' + i, 'Ongoing ' + i, i * 3)), measure: { type: 'hours', total: 0, weekly: 3 } }),
  goal_pl: JSON.stringify({ deadline: day(-5), startDay: day(-90), milestones: [1, 2, 3, 4, 5, 6].map(i => M('l' + i, 'Old ' + i, -80 + i * 10)), measure: { type: 'hours', total: 20 } }),
};
let writes = 0;
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { writes++; store[k] = s; },
  updateTask: async (id, u) => { Object.assign(tasks.find(t => t.id === id), u); }, addTask: async () => 'x', addProject: async () => 'np', updateProject: async () => {},
  startTracking: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; try { w.localStorage.setItem('gc_r18_tl', '{bad json'); } catch (e) { /* ignore */ } } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = s => { const e = typeof s === 'string' ? q(s) : s; return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
  const ev = (el, type) => el.dispatchEvent(new w.Event(type, { bubbles: true }));
  const key = (el, k) => el.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true }));
  const G = id => JSON.parse(store['goal_' + id]); const T18 = () => w.__gcTest.r18;
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  await wait(300);
  const openGoal = async id => { q('[data-tab=goals]').click(); await wait(40); q('[data-act=open-goal][data-id=' + id + ']').click(); await wait(80); };

  // ---------- the scale (pure) ----------
  const R = T18();
  const kA = R.knots(57, 4, 'all', 1000);
  ok('3 whole goal: the next 14 days get 40% of the width of a long goal', kA && Math.abs(R.posK(kA, 18) - R.posK(kA, 4) - 0.4) < 1e-9, JSON.stringify(kA));
  ok('3 whole goal: the rest shares 60% evenly (same width per day before and after)', Math.abs(R.posK(kA, 4) / 4 - (1 - R.posK(kA, 18)) / 39) < 1e-9);
  const inv = (k, span) => { for (let x = 0; x <= span; x++) { if (Math.round(R.dayK(k, R.posK(k, x))) !== x) return x; } return -1; };
  ok('3 whole goal: every day maps back to itself (inverse)', inv(kA, 57) === -1, inv(kA, 57));
  const kW = R.knots(57, 4, 'win', 1000);
  ok('3 next 2 weeks: 3 days back to 14 ahead fill all but the squeezed ends', kW && kW.length === 4 && kW.zl > 0 && kW.zr > 0 && Math.abs(R.posK(kW, 1) - kW.zl) < 1e-9 && Math.abs(R.posK(kW, 18) - (1 - kW.zr)) < 1e-9, JSON.stringify(kW));
  ok('3 next 2 weeks: inverse for every day', inv(kW, 57) === -1, inv(kW, 57));
  const kW0 = R.knots(40, 1, 'win', 800);
  ok('3 next 2 weeks right after the start: no left squeeze, still inverse', kW0 && kW0.zl === 0 && kW0[0][0] === 0 && kW0[1][0] > 0 && inv(kW0, 40) === -1, JSON.stringify(kW0));
  ok('3 positions grow with the day (monotonic) in both scales', [kA, kW].every(k => { for (let x = 1; x <= 57; x++) if (R.posK(k, x) < R.posK(k, x - 1)) return false; return true; }));
  ok('3 a short goal keeps the plain scale', R.knots(30, 4, 'all', 1000) === null && R.knots(20, 4, 'win', 1000) === null);
  ok('3 near the deadline the scale stays plain', R.knots(100, 99, 'all', 1000) === null);

  // ---------- grouping and label rows (pure) ----------
  const it = (x, day) => ({ x, day: day || 'd' + x });
  const gr = R.group([it(10), it(12, 'd10'), it(50), it(70), it(95), it(300), it(300, 'd300')], 26);
  ok('1 same day or closer than a diamond: one group; far apart: alone', gr.length === 3 && gr[0].length === 2 && gr[1].length === 3 && gr[2].length === 2, JSON.stringify(gr.map(g => g.map(i => i.x))));
  const gr2 = R.group([0, 20, 40, 60, 80].map(x => it(x)), 26);
  ok('1 a chain of near ones does not become one long group', gr2.every(g => g[g.length - 1].x - g[0].x < 52) && gr2.length >= 2, JSON.stringify(gr2.map(g => g.map(i => i.x))));
  const mk = Array.from({ length: 12 }, (_, i) => ({ key: 'k' + i, x: 100 + i * 30, w: 150, pri: i === 0 ? 0 : 2, o: i }));
  const P = R.plan(mk, 1000);
  const rows = Object.values(P).map(p => p.row);
  ok('2 at most 2 rows', rows.length > 0 && rows.every(r => r === 0 || r === 1), JSON.stringify(P));
  ok('2 labels that do not fit are left out (not a staircase)', Object.keys(P).length < 12);
  const overl = [0, 1].some(r => { const s = mk.filter(m => P[m.key] && P[m.key].row === r).map(m => [P[m.key].l, P[m.key].l + m.w]).sort((a, b) => a[0] - b[0]); return s.some((x, i) => i && x[0] < s[i - 1][1] + 6); });
  ok('2 no two labels overlap in a row', !overl);
  ok('2 each label stays over its marker', mk.every(m => !P[m.key] || (m.x >= P[m.key].l && m.x <= P[m.key].l + m.w)));
  ok('2 the next one gets the first row', P.k0 && P.k0.row === 0);
  ok('7 a second-row stem only through a clear column of the first row (no crossing)', mk.every(m => { const p = P[m.key]; if (!p || p.row !== 1 || !p.stem) return true; return mk.every(o => !P[o.key] || P[o.key].row !== 0 || m.x < P[o.key].l - 4 || m.x > P[o.key].l + o.w + 4); }));

  // ---------- the owner's goal ----------
  await openGoal('p1');
  const box = () => q('.mt-box');
  ok('junk in the saved switches is ignored', !!box() && !errs.length, errs.join(' | '));
  ok('5/3 switches over the line: Line · List and Next 2 weeks · Whole goal', !!q('.mt-hd [data-act=r18-view][data-v=line][aria-pressed=true]') && !!q('.mt-hd [data-act=r18-view][data-v=list]') && !!q('.mt-hd [data-act=r18-scale][data-v=all][aria-pressed=true]') && !!q('.mt-hd [data-act=r18-scale][data-v=win]'));
  ok('3 Whole goal is the default, with the non-linear scale on the box', !!box().dataset.k && T18().boxR(box()).k.length >= 3, box().dataset.k);
  const gm = qa('.r18-gm');
  const pair = gm.find(g => g.dataset.ids === 'f4,f5');
  ok('1 the two sub-goals on the same day are one marker with "2"', !!pair && txt(pair.querySelector('.r18-n')) === '2' && pair.tagName === 'BUTTON', gm.map(g => g.dataset.ids).join(' / '));
  ok('1 group markers are not drag handles (no data-id)', gm.every(g => !g.dataset.id));
  const labs = qa('.mt-l');
  ok('2 at most 2 label rows', labs.length > 0 && labs.every(l => l.dataset.row === '0' || l.dataset.row === '1'));
  const covered = new Set(); labs.forEach(l => { if (l.dataset.id) covered.add(l.dataset.id); qa('.mt-l [data-ids]').forEach(b => b.dataset.ids.split(',').forEach(x => covered.add(x))); });
  ok('2 every sub-goal is in a label or in a "+N" list', owner.every(m => covered.has(m.id)), owner.filter(m => !covered.has(m.id)).map(m => m.id).join(','));
  ok('2 "+N" says how many more', qa('.r18-more').every(b => b.textContent === '+' + (b.dataset.ids.split(',').length - 1)));
  ok('4 more than 5 sub-goals and no names: no stage names, no stubs', !q('.mt-sgn'));
  ok('6 Today is drawn, on top (z-index above the diamonds)', !!q('.mt-today') && !!q('.mt-today-l') && /\.mt-today\{z-index:6/.test(doc.head.innerHTML));
  ok('3 Today sits where the scale puts it', Math.abs(parseFloat(q('.mt-today').style.left) - T18().pos(T18().boxR(box()), day(0))) < 0.01);

  // the group's list card
  pair.focus(); pair.click(); await wait(40);
  let pop = q('.pop');
  ok('1 a group marker opens the round 17 card with its sub-goals', !!pop && pop.classList.contains('r17-pop') && pop.querySelectorAll('.r18-gr').length === 2 && /2 sub-goals/.test(txt(pop.querySelector('.r17-hd'))));
  ok('1 each row: name, date, days left, a tick', /Atestare Criptografie/.test(txt(pop)) && /in 3 days/.test(txt(pop)) && pop.querySelectorAll('.r18-gr .dl-ok[data-x=tick]').length === 2 && /1 of 4 h|0 of 4 h/.test(txt(pop)), txt(pop));
  ok('1 keyboard: focus goes to the first name', doc.activeElement && doc.activeElement.classList.contains('r18-gn'));
  key(doc.activeElement, 'Escape'); await wait(30);
  ok('1 Escape closes it, focus back on the marker', !q('.pop') && doc.activeElement && doc.activeElement.classList.contains('r18-gm'));
  q('.r18-gm[data-ids="f4,f5"]').click(); await wait(40);
  q('.pop .r18-gn[data-id=f4]').click(); await wait(40);
  ok('1 a name opens its normal sub-goal card, pointing at the group marker', !!q('.pop .r7-card[data-id=f4]') && q('.pop').classList.contains('r17-pop') && q('.pop')._anchor === q('.r18-gm[data-ids="f4,f5"]'));
  key(doc.activeElement, 'Escape'); await wait(30);
  const w0 = writes;
  q('.r18-gm[data-ids="f4,f5"]').click(); await wait(40);
  q('.pop .dl-ok[data-id=f4]').click(); await wait(120);
  ok('1 the tick marks it done (a synced save), Undo is offered', !!G('p1').milestones.find(m => m.id === 'f4').done && writes > w0 && /Undo/.test(txt('.toast')), txt('.toast'));
  q('.toast button').click(); await wait(100);
  ok('...and Undo opens it again', !G('p1').milestones.find(m => m.id === 'f4').done);
  const chip = q('.r18-more');
  if (chip) { chip.click(); await wait(40); ok('2 "+N" opens the list of the hidden ones', !!q('.pop .r18-gls') && q('.pop').querySelectorAll('.r18-gr').length === chip.dataset.ids.split(',').length); key(doc.activeElement, 'Escape'); await wait(30); }
  else ok('2 "+N" exists at the default width', false);

  // drag and the "+ date" hover go back through the same scale
  const inn = q('.mt-in'); inn.getBoundingClientRect = () => ({ left: 0, right: 1000, top: 0, bottom: 100, width: 1000, height: 100 });
  const BR = T18().boxR(box()); let bad = '';
  for (let n = -4; n <= 53; n++) { const x = T18().pos(BR, day(n)) / 100 * 1000; const got = T18().dayAt(box(), x); if (got !== day(n)) { bad = n + ' → ' + got; break; } }
  ok('3 every day: position → day gives the same day back (hover and drag)', !bad, bad);
  const dm = q('.mt-m[data-id=f9]'), x16 = T18().pos(BR, day(16)) / 100 * 1000;
  dm.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true, clientX: T18().pos(BR, day(17)) / 100 * 1000, button: 0 }));
  dm.dispatchEvent(new w.MouseEvent('pointermove', { bubbles: true, clientX: x16 + 1 }));
  dm.dispatchEvent(new w.MouseEvent('pointerup', { bubbles: true, clientX: x16 + 1 })); await wait(120);
  ok('3 dragging a diamond saves the day under the pointer in the non-linear scale', G('p1').milestones.find(m => m.id === 'f9').date === day(16), G('p1').milestones.find(m => m.id === 'f9').date);
  q('.toast button').click(); await wait(100);

  // Next 2 weeks
  const sw = q('[data-act=r18-scale][data-v=win]'); sw.focus(); sw.click(); await wait(60);
  ok('3 Next 2 weeks: saved per goal on this device', JSON.parse(w.localStorage.getItem('gc_r18_tl')).p1.s === 'win');
  ok('3 Next 2 weeks: the squeezed ends are hatched, week starts marked', qa('.r18-zone').length === 2 && qa('.mt-mo.r18-wk').length >= 1);
  ok('3 the switch shows the choice and keeps the focus', q('[data-act=r18-scale][data-v=win]').getAttribute('aria-pressed') === 'true' && doc.activeElement === q('[data-act=r18-scale][data-v=win]'));
  const BW = T18().boxR(box());
  ok('3 Next 2 weeks: tomorrow and the day in 14 days are far apart', T18().pos(BW, day(14)) - T18().pos(BW, day(1)) > 55 && T18().pos(BW, day(14)) - T18().pos(BW, day(1)) > 3 * (T18().pos(T18().boxR(box()), day(53)) - T18().pos(BW, day(20))), T18().pos(BW, day(14)) + ' ' + T18().pos(BW, day(1)));
  ok('3 Next 2 weeks: the month ticks follow the scale', qa('.mt-tk:not(.r18-wt)').every(t => { const p = parseFloat(t.style.left); return p >= 0 && p <= 100; }) && qa('.mt-tk').length >= 2);
  await openGoal('p3'); await openGoal('p1');
  ok('3 the choice is remembered when the goal is opened again', q('[data-act=r18-scale][data-v=win]').getAttribute('aria-pressed') === 'true');
  q('[data-act=r18-scale][data-v=all]').click(); await wait(60);

  // List
  q('[data-act=r18-view][data-v=list]').click(); await wait(60);
  // on the last day of a week no open sub-goal is due this week any more, so that heading is left out (the first open one is tomorrow)
  const thisWeek = (() => { const x = new Date(d); x.setDate(x.getDate() + 1); return x.getDay() !== 1; })();
  ok('5 List: saved per goal, the line is gone, This week / Later / Done', JSON.parse(w.localStorage.getItem('gc_r18_tl')).p1.v === 'list' && !q('.mt') && qa('.r18-lh').map(e => txt(e).replace(/ · \d+$/, '')).join('|') === (thisWeek ? 'This week|' : '') + 'Later|Done', qa('.r18-lh').map(e => txt(e)).join('|'));
  ok('5 List: the scale switch is hidden, Line · List stays', !q('[data-act=r18-scale]') && !!q('[data-act=r18-view][data-v=line]'));
  const rows5 = qa('.r18-r');
  ok('5 List: every sub-goal once, by date', rows5.length === 12 && rows5.filter(r => !r.classList.contains('done')).map(r => r.querySelector('[data-id]').dataset.id).join(',') === 'f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12');
  const tp = rows5.find(r => r.querySelector('[data-id=f2]'));
  ok('5 List: days left, progress (tasks / hours), a tick', /tomorrow/.test(txt(tp)) && /0 of 2 tasks done/.test(txt(tp)) && !!tp.querySelector('.dl-ok[data-act=ms-done]') && /of 4 h/.test(txt(rows5.find(r => r.querySelector('[data-id=f5]')))) && tp.classList.contains('next'), txt(tp));
  tp.querySelector('.r18-rn').click(); await wait(40);
  ok('5 List: a row opens the sub-goal card', !!q('.pop .r7-card[data-id=f2]'));
  key(doc.activeElement, 'Escape'); await wait(30);
  q('[data-act=r7-add]').click(); await wait(40);
  ok('5 List: "Add to the line" opens the add card with its several-names rows', !!q('.pop .r7-names [data-k=t]') && !!q('.pop [data-x=add]'));
  key(doc.activeElement, 'Escape'); await wait(30);
  await openGoal('p3'); await openGoal('p1');
  ok('5 List is remembered for this goal', !!q('.r18-list'));
  q('[data-act=r18-view][data-v=line]').click(); await wait(60);

  // a goal with 3 sub-goals looks as before
  await openGoal('p3');
  ok('a 3-sub-goal goal: no switches, plain scale, every label, no "+N"', !q('.r18-sw') && !box().dataset.k && qa('.mt-l').length === 3 && !q('.r18-more') && !q('.r18-gm'));
  ok('4 5 sub-goals or fewer: every stage drawn as before', qa('.mt-sgn').length === 4 && txt('.mt-sgn[data-i="0"]') === 'Stage 1');
  ok('7 first-row labels have a short stem', qa('.mt-stem').length === 3 && qa('.mt-l').every(l => l.dataset.row === '0'));

  // more than 5 sub-goals, one stage named
  await openGoal('p5');
  // round 22: a named stage on a busy line is a phase: its band runs from the start, and the rest after it is one more band
  ok('4 more than 5 sub-goals: the stage the owner named is a phase, then the rest (no "STAGE 9" stubs)', txt(qa('.mt-sgn')[0]) === 'Practice tests' && qa('.mt-sgn').length <= 2 && qa('.mt-sgn[data-def]').every(x => x.textContent === 'Then') && !qa('.mt-sgn').some(x => /Stage \d/i.test(x.textContent)), qa('.mt-sgn').map(x => x.textContent));
  q('.mt-sgn').click(); await wait(30);
  ok('4 ...and it can still be renamed', !!q('.pop [data-k=t]') && q('.pop [data-k=t]').value === 'Practice tests');
  key(doc.activeElement, 'Escape'); await wait(30);

  // ongoing and past deadline
  await openGoal('po');
  ok('an ongoing goal with many sub-goals draws (no deadline cap)', !!q('.mt-m[data-id=o1]') && !q('.mt-cap.end') && !!q('.r18-sw'));
  await openGoal('pl');
  ok('a goal past its deadline: no scale switch (Today is outside), List still offered', !q('[data-act=r18-scale]') && !!q('[data-act=r18-view]') && !box().dataset.k);

  // phone: List for every goal (round 23: under 600 px; a Line chosen on a wide screen stays stored for wide screens)
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true });
  await openGoal('p5');
  ok('phone: List by default', !!q('.r23-pl'));
  await openGoal('p1');
  ok('phone: a goal where Line was chosen on a wide screen shows the List (round 23)', !q('.mt') && !!q('.r23-pl'));
  await openGoal('p3');
  ok('phone: a small goal shows the List too (round 23)', !q('.mt') && !!q('.r23-pl'));
  Object.defineProperty(w, 'innerWidth', { value: 1024, configurable: true });

  // storage off: the switch still works for this visit
  const ls = w.localStorage.setItem; w.localStorage.setItem = () => { throw new Error('off'); };
  await openGoal('po'); q('[data-act=r18-view][data-v=list]').click(); await wait(60);
  ok('storage off: the switch still works', !!q('.r18-list'));
  w.localStorage.setItem = ls;

  ok('no new synced fields on the goals', ['p1', 'p3', 'p5'].every(id => Object.keys(G(id)).every(k => !/r18|view|scale/.test(k))));
  ok('no script errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})();
