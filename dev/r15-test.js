// Round 15 motion: FLIP slides (move, reorder, Undo), the bulk tint and __gcMotion.mark, progress tweens (rings, bars,
// the day bar), new rows, page changes, the sub-goal diamond, the finish card, the once-a-day glow; nothing at all
// with reduced motion or when the preference cannot be read. usage: node r15-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const at = (hh, mm) => { const x = new Date(d); x.setHours(hh, mm, 0, 0); return x.getTime(); };
const M = 60000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 30 * M, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1, dueDay: day(0) }, o);
const mk = () => [
  T('A', 'Class', { dueDay: null, dueWithTime: at(23, 0) }),
  T('U1', 'Grammar unit', { created: 4 }),
  T('U2', 'Vocabulary', { created: 5 }),
  T('U3', 'Listening', { created: 6 }),
  T('X', 'Finished one', { isDone: true, doneOn: Date.now(), created: 7, timeSpent: M, timeSpentOnDay: { [day(0)]: M } }),
];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish', theme: { primary: '#e91e63' } }];
const mkStore = () => ({
  settings: JSON.stringify({ dayLimits: [30, 30, 30, 30, 30, 30, 30], dailyLimitMin: 30, weekendLimitMin: 30, weekStart: 1 }),
  goal_p1: JSON.stringify({ deadline: day(30), startDay: day(-5), milestones: [{ id: 'm1', title: 'Unit 1', date: day(2) }, { id: 'm2', title: 'Unit 2', date: day(9) }], measure: { type: 'tasks', total: 0, weekly: 0 } }),
});
const wait = ms => new Promise(r => setTimeout(r, ms));
async function open(tasks, store, setup) {
  const api = {
    getTasks: async () => tasks.map(t => JSON.parse(JSON.stringify(t))), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, u) => { Object.assign(tasks.find(t => t.id === id), JSON.parse(JSON.stringify(u))); },
    addTask: async () => 'x', deleteTask: async () => {}, startTracking: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
  };
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; if (setup) setup(w); } });
  const w = dom.window; const errs = []; w.addEventListener('error', e => errs.push(e.message));
  await wait(400);
  w.document.querySelector('[data-tab=today]').click(); await wait(60);
  return { w, doc: w.document, errs };
}
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + JSON.stringify(extra) : '')); };
  const tasks = mk(), store = mkStore();
  const { w, doc, errs } = await open(tasks, store, w => { w.__gcR15Force = true; });
  const R = w.__gcTest.r15, q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)];
  // jsdom has no layout: a row's box comes from its place in the page (40 px per row)
  // (only the main Today list has a box here: the goal cards repeat the same tasks)
  R.rect(el => { const i = el.matches('.r7-tdl .tl-row') ? qa('.r7-tdl .tl-row').indexOf(el) : -1; const top = i < 0 ? 0 : 100 + i * 40; return i < 0 ? { left: 0, top: 0, width: 0, height: 0, bottom: 0, right: 0 } : { left: 0, top, width: 300, height: 36, bottom: top + 36, right: 300 }; });
  const order = () => qa('.r7-tdl .tl-row').map(r => r.dataset.kid).join(',');
  const row = id => qa('.r7-tdl .tl-row').find(r => r.dataset.kid === id);
  const alt = (id, k) => row(id).querySelector('input[data-done]').dispatchEvent(new w.KeyboardEvent('keydown', { key: k, altKey: true, bubbles: true, cancelable: true }));
  const L = kind => R.log().filter(x => x.kind === kind);
  const render = async () => { q('[data-tab=today]').click(); await wait(40); };

  ok('motion is on (forced) and the app has booted', R.on() && R.booted());
  ok('nothing animates on the first paint of the app', !R.log().length, R.log());
  ok('LIS keeps the longest run in order', JSON.stringify(R.lis([0, 1, 2, 4, 3, 5])) === JSON.stringify([0, 1, 2, 4, 5]) || JSON.stringify(R.lis([0, 1, 2, 4, 3, 5])) === JSON.stringify([0, 1, 2, 3, 5]), R.lis([0, 1, 2, 4, 3, 5]));

  // 1: a reorder slides the two rows that swapped, from where they were
  ok('usual order', order() === 'A,U1,U2,U3,X', order());
  R.clear(); alt('U2', 'ArrowUp'); await wait(30);
  ok('Alt+↑ reorders', order() === 'A,U2,U1,U3,X', order());
  const f1 = L('flip');
  ok('1 FLIP: U2 slides up from 40 px lower, U1 down from 40 px higher', f1.some(x => x.key === 'U2' && x.dy === 40 && x.dx === 0) && f1.some(x => x.key === 'U1' && x.dy === -40), f1);
  ok('1 rows that kept their place do not move', !f1.some(x => ['A', 'U3', 'X'].includes(x.key)), f1);
  ok('2 one row changing place is not a bulk change: no tint', !L('hl').length, L('hl'));
  ok('no page fade and no "new" rows on the same page', !L('page').length && !L('new').length, R.log());

  // 5: Undo plays backwards (just another render, same snapshot)
  await wait(900); R.clear();
  const ub = qa('.toast button').find(b => /Undo/.test(b.textContent));
  ok('Undo toast is there', !!ub);
  ub.click(); await wait(100);
  const f2 = L('flip');
  ok('5 Undo slides them back', order() === 'A,U1,U2,U3,X' && f2.some(x => x.key === 'U2' && x.dy === -40) && f2.some(x => x.key === 'U1' && x.dy === 40), [order(), f2]);

  // 2: a bulk change (autopilot, AI, any) tints every row that changed place
  R.clear();
  w.__gcTest.r13.set('todayOrder', { day: day(0), ids: ['U3', 'U2', 'U1'] }); await render();
  const hl = L('hl').map(x => x.key).sort();
  ok('2 three rows reversed: they slide and two of them get the tint (the third stays as the anchor)', order() === 'A,U3,U2,U1,X' && L('flip').length === 2 && hl.length === 2, [order(), L('flip'), hl]);
  ok('2 the tint is a class that goes away', qa('.r15-hl').length === 2);
  await wait(1400);
  ok('2 ... and it is gone after ~1.2 s', !qa('.r15-hl').length);
  R.clear();
  ok('2 __gcMotion.mark(ids) tints the rows now', w.__gcMotion.mark(['U1', 'nope']) >= 1 && row('U1').classList.contains('r15-hl') && L('mark').length >= 1 && L('mark').every(x => /^U1(#|$)/.test(x.key)));
  const nMark = L('mark').length;
  await render();
  ok('2 ... and again after the next render (it keeps fading where it was)', row('U1').classList.contains('r15-hl') && /^-\d+ms$/.test(row('U1').style.animationDelay) && L('mark').length === nMark * 2, row('U1').style.animationDelay);
  ok('2 bad input is ignored', w.__gcMotion.mark([]) === 0 && w.__gcMotion.mark([5, null]) === 0);

  // 9: a new task grows in; the others do not
  R.clear(); tasks.push(T('N1', 'New task', { created: 9 })); await w.__gcTest.reload(); await wait(40);
  const nw = L('new');
  ok('9 the new row fades/grows in', nw.length === 1 && nw[0].key === 'N1', nw);
  ok('9 nothing else counts as new', !nw.some(x => x.key !== 'N1'));
  R.clear(); ['N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9', 'N10', 'N11'].forEach((id, i) => tasks.push(T(id, 'More ' + i, { created: 20 + i })));
  await w.__gcTest.reload(); await wait(40);
  const nw2 = L('new');
  ok('9 at most 8 rows, 30 ms apart', nw2.length === 8 && nw2.every((x, i) => x.delay === i * 30), nw2);
  tasks.splice(tasks.findIndex(t => t.id === 'N2'), 10);
  await w.__gcTest.reload(); await wait(40);

  // 3/4: progress: the day bar and the goal numbers move from the old value; 4 the glow, once a day
  R.clear();
  const u1 = tasks.find(t => t.id === 'U1'); u1.timeSpent = 40 * M; u1.timeSpentOnDay = { [day(0)]: 40 * M };
  await w.__gcTest.reload(); await wait(40);
  const bars = L('bar');
  ok('4 the day bar (done part) fills from the old width', bars.some(x => /\|done\|/.test(x.key) && x.to > x.from), bars);
  ok('4 today\'s box glows when done reaches the limit', L('glow').length === 1 && w.localStorage.getItem('gcR15Glow') === day(0), L('glow'));
  R.clear(); u1.timeSpentOnDay = { [day(0)]: 50 * M }; await w.__gcTest.reload(); await wait(40);
  ok('4 ... only once that day', !L('glow').length);
  ok('3 nothing moves when nothing changed', (await (async () => { R.clear(); await render(); return !L('bar').length && !L('ring').length && !L('flip').length; })()), R.log());

  // 8: a page change fades in once; 3 the ring of a goal counts from what the page showed last time
  R.clear(); q('[data-tab=goals]').click(); await wait(60);
  ok('8 a tab switch fades the page in (150 ms)', L('page').length === 1 && !L('flip').length, R.log());
  R.clear(); await (async () => { q('[data-tab=goals]').click(); await wait(40); })();
  ok('8 not on every re-render of the same page', !L('page').length);
  const ringBefore = Object.entries(R.prog('goals')).find(([k]) => /^p1\|ring/.test(k));
  ok('3 the ring value is remembered per goal id', !!ringBefore, R.prog('goals'));
  q('[data-tab=today]').click(); await wait(40);
  tasks.find(t => t.id === 'U3').isDone = true; tasks.find(t => t.id === 'U3').doneOn = Date.now();
  await w.__gcTest.reload(); await wait(40);
  R.clear(); q('[data-tab=goals]').click(); await wait(60);
  const rg = L('ring'), nm = L('num');
  ok('3 coming back, the ring and its number go from the old percent to the new one', rg.length >= 1 && rg[0].from === ringBefore[1] && rg[0].to > rg[0].from && nm.some(x => x.from === rg[0].from && x.to === rg[0].to), [ringBefore, rg, nm]);

  // 6: the sub-goal diamond fills and draws its check once
  const card = q('.goal-card[data-id=p1]'); card.click(); await wait(80);
  ok('goal page with the timeline', !!q('.mt-m[data-id=m1]') && !q('.mt-m[data-id=m1]').classList.contains('done'));
  const msBtn = () => q('[data-act=ms-done][data-id=m1]');
  if (msBtn()) { R.clear(); msBtn().click(); await wait(120); }
  else { // no inline button on this page: tick it from the store and redraw
    const g = JSON.parse(store.goal_p1); g.milestones[0].done = true; store.goal_p1 = JSON.stringify(g); await w.__gcTest.reload();
  }
  const msL = L('ms'), ck = L('check');
  ok('6 the diamond fills and the check draws, once', q('.mt-m[data-id=m1]') && q('.mt-m[data-id=m1]').classList.contains('done') && msL.length === 1 && msL[0].key === 'm1' && ck.length >= 1 && q('.mt-m[data-id=m1] svg path').getAttribute('pathLength') === '1', [msL, ck, !!msBtn()]);
  R.clear(); q('[data-tab=goals]').click(); await wait(40);
  ok('6 not again on the next render', !L('ms').length);

  // 7: the finish card rises (after the ring closed)
  R.clear(); doc.getElementById('modal-root').innerHTML = '<div class="modal-bg"><div class="modal"><div class="r11g-fin"><h3>Goal completed</h3></div></div></div>'; await wait(20);
  ok('7 the finish card rises gently', L('fin').length === 1, R.log());
  doc.getElementById('modal-root').innerHTML = '';

  // a move to a place off screen fades instead of sliding a long way
  R.rect(el => { const i = el.matches('.r7-tdl .tl-row') ? qa('.r7-tdl .tl-row').indexOf(el) : -1; if (i < 0) return { left: 0, top: 0, width: 0, height: 0, bottom: 0, right: 0 }; const top = 100 + i * 400; return { left: 0, top, width: 300, height: 36, bottom: top + 36, right: 300 }; });
  q('[data-tab=today]').click(); await wait(40);
  R.clear(); w.__gcTest.r13.set('todayOrder', { day: day(0), ids: ['U1', 'U2', 'U3'] }); await render();
  ok('1 a row whose new place is off screen fades in place', L('fade').length >= 1 && L('fade').every(x => !L('flip').some(y => y.key === x.key)), R.log());
  ok('no script errors (forced motion)', !errs.length, errs);

  // ---------- reduced motion, and a browser that cannot say: nothing animates ----------
  for (const mode of ['reduce', 'unknown']) {
    const t2 = mk(), s2 = mkStore(); let calls = 0;
    const o = await open(t2, s2, w2 => {
      w2.Element.prototype.animate = function () { calls++; return { cancel() {}, finished: Promise.resolve() }; };
      if (mode === 'reduce') w2.matchMedia = qq => ({ matches: /: reduce/.test(qq), media: qq, addListener() {}, removeListener() {} });
    });
    const r2 = o.w.__gcTest.r15, qa2 = s => [...o.doc.querySelectorAll(s)];
    const row2 = id => qa2('.r7-tdl .tl-row').find(r => r.dataset.kid === id);
    row2('U2').querySelector('input[data-done]').dispatchEvent(new o.w.KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true, cancelable: true })); await wait(40);
    o.w.__gcTest.r13.set('todayOrder', { day: day(0), ids: ['U3', 'U2', 'U1'] }); o.doc.querySelector('[data-tab=today]').click(); await wait(40);
    o.doc.querySelector('[data-tab=goals]').click(); await wait(40); o.doc.querySelector('[data-tab=today]').click(); await wait(40);
    const mk2 = o.w.__gcMotion.mark(['U1']);
    ok('(' + mode + ') motion is off', !r2.on());
    ok('(' + mode + ') nothing animates: no element.animate call, no tint, no mark', calls === 0 && !qa2('.r15-hl,.r15-glow').length && mk2 === 0, { calls, mk2 });
    ok('(' + mode + ') no script errors', !o.errs.length, o.errs);
  }
  // ... and the same steps with motion allowed do call element.animate (the check above can fail)
  {
    const t3 = mk(), s3 = mkStore(); let calls = 0;
    const o = await open(t3, s3, w3 => {
      w3.Element.prototype.animate = function () { calls++; return { cancel() {}, finished: Promise.resolve() }; };
      w3.matchMedia = qq => ({ matches: /no-preference/.test(qq), media: qq, addListener() {}, removeListener() {} });
    });
    o.doc.querySelector('[data-tab=goals]').click(); await wait(40);
    ok('(allowed) motion on through the real check, and a tab switch animates', o.w.__gcTest.r15.on() && calls >= 1, calls);
  }
  console.log(fail ? fail + ' FAILED' : 'all passed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('TEST FAIL', e && e.stack); process.exit(1); });
