// Round 9 B: Progress week charts start at the first recorded week (P1), no clipped top label (P3), the Year
// time squares start at the first recorded day or 6 months back (P2), the month plan boxes appear after
// "Plan this month" or when a plan exists (P4), roadmap tips on bars and diamonds (P5), explanations behind
// a small "?" (N1), page titles (F1), and the render-pass memo gives the same pages as without it (F2).
// usage: node r9b-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000, Y = +day(0).slice(0, 4);
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const mkWorld = (settings, goals, extraTasks) => {
  const tasks = [
    T('a', 'Gramatică', { timeSpentOnDay: { [day(0)]: 9 * H, [day(-1)]: 1 * H, [day(-10)]: 1 * H }, timeSpent: 11 * H, timeEstimate: 2 * H, dueDay: day(1) }),
    T('b', 'Apeluri', { projectId: 'p2', timeSpentOnDay: { [day(-50)]: 1 * H, [day(-3)]: 2 * H }, timeSpent: 3 * H }),
    T('c', 'Examen', { projectId: 'p3', timeSpentOnDay: { [day(-140)]: 1 * H, [day(-2)]: 1 * H }, timeSpent: 2 * H }),
  ].concat(extraTasks || []);
  const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Matematica: trec AM și ALGA', theme: { primary: '#e91e63' } },
    { id: 'p2', title: 'Al doilea job (apeluri)', theme: { primary: '#ff9800' } }, { id: 'p3', title: 'Trec restul examenelor', theme: { primary: '#3f51b5' } }];
  const store = { settings: JSON.stringify(Object.assign({ dailyLimitMin: 120, weekendLimitMin: 120, weekStart: 1 }, settings)) };
  Object.keys(goals).forEach(k => { store['goal_' + k] = JSON.stringify(goals[k]); });
  return { store, api: {
    getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id), ch); }, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
  } };
};
const goals = () => ({
  p1: { deadline: day(40), startDay: day(-12), milestones: [{ id: 'm1', title: 'Atestare AM', date: day(8) }, { id: 'm2', title: 'Examen ALGA', date: day(30) }], measure: { type: 'hours', total: 40, weekly: 6 }, priority: 1 },
  p2: { deadline: day(25), startDay: day(-60), milestones: [], measure: { type: 'hours', total: 20, weekly: 3 }, priority: 2 },
  p3: { deadline: day(60), startDay: day(-150), milestones: [], measure: { type: 'hours', total: 30, weekly: 2 }, priority: 2 },
});
const boot = async (settings, gs, extra) => {
  const wld = mkWorld(settings || {}, gs || goals(), extra);
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = wld.api; w.scrollTo = () => {}; w.print = () => {}; } });
  await new Promise(r => setTimeout(r, 300));
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)];
  return { dom, w, doc, q, qa, errs, t: w.__gcTest, store: wld.store, SET: () => JSON.parse(wld.store.settings) };
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + JSON.stringify(extra) : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();
  let W = await boot(); let { q, qa, t, w } = W;
  const tab = async n => { q('.tab[data-tab=' + n + ']').click(); await wait(50); };
  const pick = async v => { const s = q('#pg-goal'); s.value = v; s.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(60); };
  const periods = () => qa('[data-act=pg-period]').map(b => b.dataset.p);

  // ---------- P1: the week charts start at the first recorded week ----------
  const dw = pids => t.pgDataWeeks(pids);
  ok('P1 data weeks: p1 recorded 10 days ago, p2 50 days ago, p3 140 days ago', dw(['p1']) >= 2 && dw(['p1']) <= 3 && dw(['p2']) >= 8 && dw(['p2']) <= 9 && dw(['p3']) >= 20 && dw(['p3']) <= 21, [dw(['p1']), dw(['p2']), dw(['p3'])]);
  ok('P1 a goal with 2-3 weeks of data still shows 4 weeks, whatever the period', ['4w', '12w', 'all'].every(p => t.pgWeeks(p, ['p1']).length === 4));
  ok('P1 12 weeks is capped to the weeks with data (p2)', t.pgWeeks('12w', ['p2']).length === dw(['p2']) && t.pgWeeks('all', ['p2']).length === dw(['p2']));
  ok('P1 12 weeks stays 12 when there is more data, All goes back to the first record (p3)', t.pgWeeks('12w', ['p3']).length === 12 && t.pgWeeks('all', ['p3']).length === dw(['p3']));
  const wk = t.pgWeeks('all', ['p3']);
  ok('P1 the first week shown holds the first record, the last is this week', wk[0][0] <= day(-140) && wk[0][1] >= day(-140) && wk[wk.length - 1][0] <= day(0) && wk[wk.length - 1][1] >= day(0), wk[0]);
  ok('P1 no goals with time: 4 weeks', t.pgWeeks('all', []).length === 4);
  await tab('progress');
  ok('P1 All goals: 12 weeks by default, buttons 4 / 12 / All (data goes back 20 weeks)', qa('.st-card .cb-c').length === 12 && periods().join() === '4w,12w,all', periods());
  q('[data-act=pg-period][data-p=all]').click(); await wait(60);
  ok('P1 All starts at the first recorded week, not a year back', qa('.st-card .cb-c').length === dw(['p1', 'p2', 'p3']) && qa('.pd-card .cb-c').length === dw(['p1', 'p2', 'p3']), qa('.st-card .cb-c').length);
  await pick('p2');
  ok('P1 a goal with 8-9 weeks: only 4 weeks and 12 weeks offered, 12 weeks pressed for a saved All', periods().join() === '4w,12w' && q('[data-act=pg-period][aria-pressed=true]').dataset.p === '12w' && qa('.pd-card .cb-c').length === dw(['p2']), periods());
  await pick('p1');
  ok('P1 a goal with under 4 weeks: no period buttons, 4 weeks shown', !periods().length && qa('.pd-card .cb-c').length === 4);
  ok('P1 the saved period is kept for later (All)', W.SET().progress.period === 'all');

  // ---------- P3: the top label has room ----------
  ok('P3 charts get room above the plot (.cb padding-top) so "10h" is not cut', /\.cb\{padding-top:9px\}/.test(html));
  const db = q('.db-card');
  const labs = qa('.db-card .cb-g span').map(s => s.textContent);
  ok('P3 the day bars have a top label in hours (here 9h on one day)', labs.length >= 2 && /h$/.test(labs[labs.length - 1]), labs);
  ok('P3 a dashed line near the top puts its label below the line', !db || !q('.db-card .cb-l') || (() => { const l = q('.db-card .cb-l'); return parseFloat(l.style.bottom) > 84 ? l.classList.contains('lo') : !l.classList.contains('lo'); })());

  // ---------- N1 + F1 on Progress ----------
  ok('N1 Progress: no grey caption under the charts, no footer sentence', !q('.cb-cap') && !q('.pg-foot'));
  ok('N1 Progress: each chart that had a caption has a ? next to its title', qa('.pg-grid .cb-card .tc-head h4 .r9-q').length >= 3, qa('.pg-grid .cb-card .tc-head h4 .r9-q').length);
  ok('N1 the ? is a keyboard-reachable button with the text in data-r9tip', qa('.r9-q').every(b => b.tagName === 'BUTTON' && b.type === 'button' && b.getAttribute('data-r9tip').length > 10 && b.getAttribute('aria-label')));
  ok('F1 Progress title like the others (h1.r9-t)', !!q('.pg-head h1.r9-t') && /^Progress/.test(txt(q('.pg-head h1'))));
  // the ? opens on click (touch) and on focus (keyboard), Escape closes
  const qb = q('.pd-card .r9-q'); qb.click(); await wait(10);
  const tip = () => W.doc.getElementById('r9-tip');
  ok('N1 a tap on ? shows its text in one box', !!tip() && !tip().hidden && /Grey stripes/.test(txt(tip())) && qb.getAttribute('aria-describedby') === 'r9-tip');
  qb.click(); await wait(10);
  ok('N1 a second tap hides it', tip().hidden);
  qb.focus(); await wait(10);
  ok('N1 focus by keyboard shows it', !tip().hidden && /Grey stripes/.test(txt(tip())));
  W.doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(10);
  ok('N1 Escape hides it', tip().hidden);

  // ---------- Year ----------
  await tab('year');
  ok('F1 Year title like the others, the year between the arrows, no This year button on this year', !!q('.cal-head h1.r9-t') && txt(q('.r9-nav b')) === String(Y) && !q('[data-act=yr-today]') && !!q('.cal-head [data-act=go-tab][data-t=history]'));
  // P5 roadmap tips
  const bar = q('.rm-row[data-id=p1] .rm-bar');
  ok('P5 a bar carries goal, dates, progress and the next sub-goal', bar && bar.getAttribute('data-r9h') === 'Matematica: trec AM și ALGA' && /→/.test(bar.getAttribute('data-r9tip')) && /\d+% done/.test(bar.getAttribute('data-r9tip')) && /Next sub-goal: Atestare AM/.test(bar.getAttribute('data-r9tip')) && !bar.title, bar && bar.getAttribute('data-r9tip'));
  const dm = qa('.rm-row[data-id=p1] .rm-ms');
  ok('P5 diamonds are focusable and name the sub-goal, date and progress', dm.length >= 1 && dm.every(x => x.getAttribute('tabindex') === '0' && /\d+%|done/.test(x.getAttribute('data-r9tip')) && x.getAttribute('aria-label')) && /Atestare AM · /.test(dm.map(x => x.getAttribute('data-r9tip')).join('\n')), dm.map(x => x.getAttribute('data-r9tip')));
  bar.dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true })); await wait(10);
  ok('P5 hovering a bar shows the tip with the goal name in bold', !tip().hidden && txt(tip().querySelector('b')) === 'Matematica: trec AM și ALGA' && /% done/.test(txt(tip())));
  q('.yr-focus').dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true })); await wait(10);
  ok('P5 moving away hides it', tip().hidden);
  dm[0].focus(); await wait(10);
  ok('P5 focusing a diamond shows its sub-goal', !tip().hidden && /Atestare AM|Examen ALGA/.test(txt(tip())));
  q('.rm-row[data-id=p2]').focus(); await wait(10);
  ok('P5 focusing a roadmap row shows its bar\'s tip', !tip().hidden && /Al doilea job/.test(txt(tip())));
  // quarter card: no advice line
  ok('Year quarter card: no "goals active this quarter" advice line', !q('.yr-focus .yr-note') && !/active this quarter/.test(txt(q('.yr-focus'))));
  ok('N1 Year: the roadmap sentence is behind a ?', !/Each bar runs/.test(txt(q('#view'))) && /Each bar runs/.test(q('.rm-head .r9-q').getAttribute('data-r9tip')));
  // P4 month plan
  ok('P4 no plan this month: no Plan boxes, a Plan this month button, logged time shown', !q('[data-mp]') && !!q('[data-act=r9-mp-open]') && /Nothing logged|logged/.test(txt(q('.mp-row'))) && !q('.yr-foot'));
  q('[data-act=r9-mp-open]').click(); await wait(60);
  ok('P4 after Plan this month: a box per goal, the first one has focus, the button is gone', qa('[data-mp]').length === 3 && W.doc.activeElement === q('[data-mp]') && !q('[data-act=r9-mp-open]'));
  const inp = q('[data-mp=p1]'); inp.value = '20'; inp.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(80);
  ok('P4 a typed plan is saved in the goal as before', JSON.parse(W.store.goal_p1).monthPlan[day(0).slice(0, 7)] === 20 && !!q('.mp-row .bar'));
  q('[data-act=mp-next]').click(); await wait(60);
  ok('P4 next month without a plan: the button again, no boxes', !q('[data-mp]') && !!q('[data-act=r9-mp-open]'));
  q('[data-act=mp-prev]').click(); await wait(60);
  ok('P4 back on a month with a plan: the boxes show without a click', qa('[data-mp]').length === 3 && q('[data-mp=p1]').value === '20');
  // P2 time squares
  const from = t.r9HeatFrom(['2025-02-10', '2025-03-01'], 2025);
  ok('P2 a past year with work since February starts at the first recorded day', from === '2025-02-10', from);
  ok('P2 a past year with work only in autumn shows the last 6 months (from 1 July)', t.r9HeatFrom(['2025-10-01'], 2025) === '2025-07-01' && t.r9HeatFrom([], 2025) === '2025-07-01', t.r9HeatFrom(['2025-10-01'], 2025));
  ok('P2 a year still to come shows whole', t.r9HeatFrom([], Y + 1) === (Y + 1) + '-01-01');
  const six = (() => { const b = new Date(+day(0).slice(0, 4), +day(0).slice(5, 7) - 1, +day(0).slice(8)); const s = new Date(b.getFullYear(), b.getMonth() - 5, 1); const v = s.getFullYear() + '-' + String(s.getMonth() + 1).padStart(2, '0') + '-' + String(s.getDate()).padStart(2, '0'); return v < Y + '-01-01' ? Y + '-01-01' : v; })();
  ok('P2 this year: recent work only, so this month and the 5 before (never before 1 January)', t.r9HeatFrom([day(-2)], Y) === six, [t.r9HeatFrom([day(-2)], Y), six]);
  const cells = qa('.hm-g .hm-c'), inR = cells.filter(c => !c.classList.contains('out'));
  // the range starts 5 months before this month but never before 1 January, so from January to June it is the whole year
  const p2Days = Math.round((new Date(Y, 11, 31) - new Date(+six.slice(0, 4), +six.slice(5, 7) - 1, +six.slice(8))) / 86400000) + 1;
  ok('P2 the page draws only that range: fewer squares than a whole year, square cells, months over the columns', inR.length === p2Days && inR.length > 150 && inR[0].title.length > 0 && !!q('.hm-in.r9') && qa('.hm-mo span').length >= 6 && /repeat\(\d+,var\(--hm-r\)\)/.test(q('.hm-mo').getAttribute('style')), [inR.length, qa('.hm-mo span').length]);
  ok('N1 squares: the explanation is behind a ?, the numbers and the legend stay', !/One square is one day/.test(txt(q('#view'))) && /One square is one day/.test(q('.hm-wrap').parentNode.querySelector('.r9-q').getAttribute('data-r9tip')) && /on \d+ days?\./.test(txt(q('.hm-wrap').parentNode)) && !!q('.hm-leg'));

  // ---------- Week review ----------
  await tab('review');
  ok('F1 Week review title like the others, the week between the arrows', !!q('.cal-head h1.r9-t') && /Week review/.test(txt(q('.cal-head h1'))) && /–/.test(txt(q('.r9-nav b'))) && !q('[data-act=rv-today]'));
  ok('N1 Week review: the long grey lines moved behind ?', !/Saved when you click outside|They come from the timer|From the start times|The dashed line is your limit|From the timer and logged time/.test(txt(q('#view'))) && qa('#view .r9-q').length >= 4, qa('#view .r9-q').length);
  ok('N1 a result line stays visible: today is above its 2h limit', /Above the limit on/.test(txt(q('.wc-days'))));
  q('[data-act=rv-prev]').click(); await wait(50);
  ok('F1 an earlier week offers This week', !!q('[data-act=rv-today]'));

  // ---------- History ----------
  q('.tab[data-tab=year]').click(); await wait(40); q('[data-act=go-tab][data-t=history]').click(); await wait(60);
  ok('F1 History empty: plain title, no ?, no footer', /^History$/.test(txt(q('.pg-head h1'))) && !q('.pg-foot'));
  ok('no script errors', !W.errs.length, W.errs);
  W.dom.window.close();

  // a finished goal: History shows the ? and the year line is short
  const g2 = goals(); g2.p3.completed = true; g2.p3.completedOn = day(-1);
  W = await boot({}, g2); ({ q, qa, t, w } = W);
  q('.tab[data-tab=year]').click(); await wait(40); q('[data-act=go-tab][data-t=history]').click(); await wait(60);
  ok('N1 History: the footer sentence is behind the ? next to the title', !q('.pg-foot') && /keep their numbers/.test(q('.pg-head h1 .r9-q').getAttribute('data-r9tip')));
  ok('N1 History: the save-a-year line is short, the details behind ?', /^Save a year as a file\?/.test(txt(q('.r6-yf .spacer'))) && !/stays on this device/.test(txt(q('.r6-yf'))), txt(q('.r6-yf')));

  // ---------- F2: the same pages with and without the render-pass memo ----------
  const pages = async () => {
    const o = {};
    for (const n of ['today', 'goals', 'calendar', 'year', 'progress', 'review', 'settings']) { q('.tab[data-tab=' + n + ']').click(); await wait(20); o[n] = W.doc.getElementById('view').innerHTML; }
    q('.tab[data-tab=year]').click(); await wait(20); q('[data-act=go-tab][data-t=history]').click(); await wait(20); o.history = W.doc.getElementById('view').innerHTML;
    q('.tab[data-tab=goals]').click(); await wait(20); const c = q('.goal-card[data-id=p1]'); if (c) { c.click(); await wait(20); } o.goal = W.doc.getElementById('view').innerHTML;
    return o;
  };
  const a = await pages(); t.r9Memo(false); const b = await pages(); t.r9Memo(true); const c = await pages();
  const diff = Object.keys(a).filter(k => a[k] !== b[k] || a[k] !== c[k]);
  ok('F2 every page is the same with and without the memo', !diff.length, diff);
  q('.tab[data-tab=today]').click(); await wait(30);
  ok('F2 dates come out the same as toLocaleDateString (Today title)', txt(q('.hero h1')) === new w.Date(+day(0).slice(0, 4), +day(0).slice(5, 7) - 1, +day(0).slice(8)).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }), txt(q('.hero h1')));
  ok('no script errors (finished goal)', !W.errs.length, W.errs);
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST FAIL', e); process.exit(1); });
