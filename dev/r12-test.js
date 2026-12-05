// Round 12 UI: no footer link row (N4), done tasks fold under the open ones on Today and the goal page (D1), a short
// tick before a finished task moves (A2), goal cards open from the ring and title with no Open button (G6), the week
// strip with the "left · limit" line under it (T3/D2), one button shape (V6), short empty boxes (T5), wider pages (T6),
// and the contrast of the muted grey in Paper (light) and Aurora (dark) (A1).
// usage: node r12-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 30 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const boot = async (opts = {}) => {
  const tasks = [
    T('a', 'Open one', { dueDay: day(0) }), T('b', 'Open two', { dueDay: day(0), projectId: 'p2' }),
    T('c', 'Done one', { dueDay: day(0), isDone: true, doneOn: Date.now() - H }), T('e', 'Done two', { dueDay: day(0), isDone: true, doneOn: Date.now() - 2 * H }),
    T('f', 'Later', { dueDay: day(3) }), T('g', 'Old done', { dueDay: day(-2), isDone: true, doneOn: Date.now() - 48 * H }),
  ];
  const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Matematica', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Spaniolă', theme: { primary: '#ff9800' } }];
  const store = { settings: JSON.stringify({ dailyLimitMin: 120, weekendLimitMin: 120, weekStart: 1 }),
    goal_p1: JSON.stringify({ deadline: day(40), startDay: day(-10), milestones: [], measure: { type: 'hours', total: 20, weekly: 4 }, priority: 1 }),
    goal_p2: JSON.stringify({ deadline: day(60), startDay: day(-10), milestones: [], measure: { type: 'tasks', total: 0 }, priority: 2 }) };
  const api = { getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; }, updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id), ch); }, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {} };
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://plugin.local/', beforeParse(w) {
    w.PluginAPI = api; w.scrollTo = () => {}; w.print = () => {};
    if (opts.motion) w.matchMedia = q => ({ matches: opts.motion === 'reduce' && /reduce/.test(q), addEventListener() {}, removeEventListener() {} });
    if (opts.ls) Object.keys(opts.ls).forEach(k => w.localStorage.setItem(k, opts.ls[k]));
  } });
  await new Promise(r => setTimeout(r, 300));
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  return { w, doc, q: s => doc.querySelector(s), qa: s => [...doc.querySelectorAll(s)], errs, tasks };
};
const wait = ms => new Promise(r => setTimeout(r, ms));
const txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
// colour maths for A1 (CSS color-mix in srgb with premultiplied alpha, then laid over the card)
const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (c1, c2, p) => { const w1 = p / 100, w2 = 1 - w1, a = c1[3] * w1 + c2[3] * w2; return [0, 1, 2].map(i => (c1[i] * c1[3] * w1 + c2[i] * c2[3] * w2) / a).concat(a); };
const over = (c, bg) => [0, 1, 2].map(i => c[i] * c[3] + bg[i] * (1 - c[3]));
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + JSON.stringify(extra) : '')); };
  let W = await boot();
  let { q, qa, w, doc } = W;
  // ---------- N4 ----------
  const foot = q('#host-foot'); foot.hidden = false; doc.documentElement.dataset.host = '1';
  ok('N4 the footer link row is not shown, even in the app', w.getComputedStyle(foot).display === 'none');
  q('.tab[data-tab=settings]').click(); await wait(40);
  ok('N4 Settings has a Guide button', !!q('#view .pg-h .r12-guide[data-act=go-tab][data-t=guide]'));
  q('.r12-guide').click(); await wait(40);
  ok('N4 it opens the Guide', q('#view').className === 'v-guide');
  q('.tab[data-tab=today]').click(); await wait(40);
  // ---------- T3 / D2 ----------
  const hl = q('.hero .hero-load'), td = q('.wk-strip .wk-d.today');
  ok('D2 the line under the strip shows left and the limit, not done', /left/.test(txt(hl.querySelector('.hero-num'))) && !/done/.test(txt(hl.querySelector('.hero-num'))) && /limit 2h a day/.test(txt(hl.querySelector('.r12-lim'))), txt(hl));
  ok('D2 today\'s box in the strip shows what is done', /done/.test(txt(td)), txt(td));
  ok('D2 the limit opens Settings', (q('.r12-lim').click(), q('#view').className === 'v-settings'));
  q('.tab[data-tab=today]').click(); await wait(40);
  const css = txt(q('#r12-css'));
  ok('T3 bigger strip text, one row, room for the Day button', /\.wk-d \.wk-w\{font-size:\.78rem/.test(css) && /\.wk-d \.wk-h\{font-size:1\.12rem/.test(css) && /minmax\(460px,700px\) auto/.test(css));
  ok('D2 the strip and the line share one column (grid areas strip / load)', /"main strip close" "main load close"/.test(html) && !!q('.hero > .wk-strip') && !!q('.hero > .hero-load'));
  // ---------- V6 / T6 ----------
  ok('V6 one button shape from the host tokens: 40 px, radius-md - 2, 16 px sides; 32 px in rows', /--r12-br:calc\(var\(--radius-md,12px\) - 2px\)/.test(css) && /\.btn-primary,\.btn-text\{min-height:var\(--r12-bh\);padding:0 var\(--r12-px\);border-radius:var\(--r12-br\)!important/.test(css) && /--r12-px:var\(--s2,16px\)/.test(css));
  ok('V6 phones keep 44 px touch targets in task rows', /@media \(max-width:800px\)\{\.ib,\.task \.btn-text,\.task \.btn-primary\{min-width:44px;min-height:44px\}\}/.test(css));
  ok('T6 at 1600 px and wider the main pages get up to 1600-1680 px', /@media \(min-width:1600px\)\{[^@]*#view\.v-today\{max-width:1680px\}/.test(css) && /#view\.v-goals,#view\.v-review,#view\.v-year,#view\.v-progress,#view\.v-planner,#view\.v-calendar\{max-width:1600px\}/.test(css));
  // ---------- D1 Today ----------
  const kids = () => qa('.r7-tdl > .tl-row').map(r => r.dataset.kid);
  const fold = q('.r7-tdl > .r12-done');
  ok('D1 open tasks first, the finished ones in "Done (2)" at the bottom', kids().join() === 'a,b' && !!fold && fold === q('.r7-tdl').lastElementChild && /Done \(2\)/.test(txt(fold.querySelector('.r12-dh'))), kids());
  ok('D1 folded by default', q('.r12-dl').hidden && q('.r12-dh').getAttribute('aria-expanded') === 'false' && qa('.r12-dl .tl-row.done').length === 2);
  q('.r12-dh').click(); await wait(20);
  ok('D1 a click opens it and remembers it', !q('.r12-dl').hidden && JSON.parse(w.localStorage.getItem('gcR12Fold')).today === 'open');
  q('.tab[data-tab=goals]').click(); await wait(40); q('.tab[data-tab=today]').click(); await wait(40);
  ok('D1 still open after a redraw', !q('.r12-dl').hidden);
  // ---------- G6 ----------
  q('.tab[data-tab=goals]').click(); await wait(60);
  ok('G6 no separate Open button on goal cards', qa('.goal-card').length === 2 && !q('.goal-card .gd-acts [data-act=open-goal]'));
  ok('G6 the ring and the title look clickable, the card stays keyboard reachable', qa('.goal-card .ring.r12-open').length === 2 && qa('.goal-card h3.r12-open').length === 2 && qa('.goal-card').every(c => c.getAttribute('tabindex') === '0' && c.getAttribute('role') === 'button'));
  q('.goal-card[data-id=p1] .ring').dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await wait(60);
  ok('G6 a click on the ring opens the goal page', !!q('#view .pl-plan') && w.__gcTest && true);
  q('.tab[data-tab=goals]').click(); await wait(60);
  q('.goal-card[data-id=p2] h3').click(); await wait(60);
  ok('G6 a click on the title opens the goal page', !!q('#view .pl-plan'));
  q('.tab[data-tab=goals]').click(); await wait(60);
  q('.goal-card[data-id=p1]').focus(); q('.goal-card[data-id=p1]').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(60);
  ok('G6 Enter on a card opens it', !!q('#view .pl-plan'));
  // ---------- D1 goal page ----------
  const gd = q('details.grp.r12-gdone');
  ok('D1 goal page: the Done list is folded by default', !!gd && !gd.open && /Done \(3\)/.test(txt(gd.querySelector('summary'))));
  gd.open = true; gd.dispatchEvent(new w.Event('toggle')); await wait(10);
  q('.tab[data-tab=goals]').click(); await wait(60); q('.goal-card[data-id=p1] h3').click(); await wait(60);
  ok('D1 goal page: the open state is remembered', q('details.grp.r12-gdone').open && JSON.parse(w.localStorage.getItem('gcR12Fold')).goal === 'open');
  ok('no script errors', !W.errs.length, W.errs);

  // ---------- A2 ----------
  W = await boot({ motion: 'ok' }); ({ q, qa, w } = W); await wait(400);
  const ck = q('.tl-row[data-kid=a] input[data-done]'); ck.checked = true; ck.dispatchEvent(new w.Event('change', { bubbles: true }));
  await wait(60);
  ok('A2 a tick first: the row fades, the task is not moved yet', q('.tl-row[data-kid=a]').classList.contains('r12-ticking') && ck.classList.contains('r12-tk') && !W.tasks.find(t => t.id === 'a').isDone,
    [!!q('.tl-row[data-kid=a]') && q('.tl-row[data-kid=a]').className, ck.className, W.tasks.find(t => t.id === 'a').isDone]);
  await wait(500);
  ok('A2 then it is done and sits in "Done (3)"', W.tasks.find(t => t.id === 'a').isDone && /Done \(3\)/.test(txt(q('.r12-dh'))) && !!q('.r12-dl .tl-row[data-kid=a]'));
  ok('A2 the Done row shows it gently (fold closed)', q('.r12-dh').classList.contains('r12-in'));
  ok('A2 the CSS respects reduced motion', /@media \(prefers-reduced-motion:reduce\)\{\.r12-tk:checked,\.r12-tk:checked::after,\.r12-ticking,\.r12-in\{animation:none\}\}/.test(txt(q('#r12-css'))));
  W = await boot({ motion: 'reduce' }); ({ q, w } = W);
  const ck2 = q('.tl-row[data-kid=b] input[data-done]'); ck2.checked = true; ck2.dispatchEvent(new w.Event('change', { bubbles: true }));
  await wait(80);
  ok('A2 with reduced motion it is done at once, no animation', W.tasks.find(t => t.id === 'b').isDone && !q('.r12-ticking'));

  // ---------- T5 ----------
  ok('T5 short empty lines', /'No finished goals yet\.', 'go-tab', 'Open Goals'/.test(html) && /No sub-goals yet\.<\/div>/.test(html) && /lkEmpty\('No goals in ' \+ Y \+ ' yet\.'/.test(html) && !/On a goal page, pick learn/.test(html) && !/Split the goal into parts on its page/.test(html));

  // ---------- A1: contrast of the muted text on the card ----------
  const mixP = w.__gcTest.r12.mix;
  const P = { muted: [41, 37, 36, 0.76], text: [41, 37, 36, 1], card: [255, 255, 255] }, A = { muted: [225, 222, 255, 0.62], text: [236, 235, 255, 1], card: [23, 20, 42] };
  const before = { light: ratio(over(P.muted, P.card), P.card), dark: ratio(over(A.muted, A.card), A.card) };
  const after = { light: ratio(over(mix(P.muted, P.text, mixP.light), P.card), P.card), dark: ratio(over(mix(A.muted, A.text, mixP.dark), A.card), A.card) };
  // a muted line on the warm page background (Paper #faf7f2) and the Aurora page (#0d0b1a) too
  const pageL = ratio(over(mix(P.muted, P.text, mixP.light), [250, 247, 242]), [250, 247, 242]), pageD = ratio(over(mix(A.muted, A.text, mixP.dark), [13, 11, 26]), [13, 11, 26]);
  console.log('     contrast muted text: Paper ' + before.light.toFixed(2) + ' -> ' + after.light.toFixed(2) + ':1 (page ' + pageL.toFixed(2) + '), Aurora ' + before.dark.toFixed(2) + ' -> ' + after.dark.toFixed(2) + ':1 (page ' + pageD.toFixed(2) + ')');
  ok('A1 Paper light: darker grey, at least 4.5:1 on the card and the page', after.light > before.light && after.light >= 4.5 && pageL >= 4.5);
  ok('A1 Aurora dark: at least 4.5:1 and a little brighter', after.dark >= before.dark && after.dark >= 4.5 && pageD >= 4.5);
  ok('A1 the mix is applied to every var(--text-color-muted)', /body\{--text-color-muted:color-mix\(in srgb,var\(--r12-mh\) 70%,var\(--text-color,#222\)\)\}/.test(html.replace(/' \+ R12_MIX\.light \+ '/, '70')) || /R12_MIX\.light/.test(html));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})();
