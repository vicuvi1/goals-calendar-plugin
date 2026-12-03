// Checks the Year page polish: the roadmap fits the goals by default (Fit / Year / 6 months / 3 months, old saved
// values still work), names sit in their own column, close sub-goals share a diamond; the quarter focus warns calmly;
// the month plan rows (bar only with a plan, total line); the time squares (own grid class, weekday names, lighter empty days).
// usage: node year-polish-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const mkWorld = (settings, goals) => {
  const tasks = [
    T('a', 'Grammar', { timeSpentOnDay: { [day(0)]: 1.5 * H, [day(-2)]: 1 * H }, timeSpent: 2.5 * H }),
    T('b', 'Update CV', { projectId: 'p2', timeSpentOnDay: { [day(-1)]: 1 * H }, timeSpent: 1 * H }),
    T('c', 'Run', { projectId: 'p4' }),
  ];
  const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Reach B2 level in Spanish before the trip to Madrid', theme: { primary: '#e91e63' } },
    { id: 'p2', title: 'Get a second job', theme: { primary: '#ff9800' } }, { id: 'p3', title: 'Pass exams with a 10', theme: { primary: '#3f51b5' } }, { id: 'p4', title: 'Run a 10k', theme: { primary: '#4caf50' } }];
  const store = { settings: JSON.stringify(Object.assign({ dailyLimitMin: 120, weekendLimitMin: 120, weekStart: 1 }, settings)) };
  Object.keys(goals).forEach(k => { store['goal_' + k] = JSON.stringify(goals[k]); });
  const api = {
    getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, ch) => { Object.assign(tasks.find(t => t.id === id), ch); }, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
  };
  return { store, api };
};
// four goals that start in the last week and end within two months: they do not span the year
const shortGoals = () => ({
  p1: { deadline: day(53), startDay: day(-6), milestones: [{ id: 'm1', title: 'Finish B1 review', date: day(12) }, { id: 'm2', title: 'First mock exam', date: day(14) }, { id: 'm3', title: 'Second mock', date: day(41) }], measure: { type: 'hours', total: 40, weekly: 6 }, priority: 1, monthPlan: { [day(0).slice(0, 7)]: 12 } },
  p2: { deadline: day(22), startDay: day(-4), milestones: [{ id: 'm4', title: 'CV ready', date: day(3) }], measure: { type: 'count', total: 30, weekly: 6 }, log: {}, priority: 2 },
  p3: { deadline: day(43), startDay: day(-3), milestones: [], measure: { type: 'tasks', total: 0, weekly: 4 }, priority: 1 },
  p4: { deadline: day(33), startDay: day(-2), milestones: [], measure: { type: 'count', total: 12, weekly: 3 }, log: {}, priority: 3 },
});
const boot = async (settings, goals) => {
  const wld = mkWorld(settings, goals || shortGoals());
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = wld.api; w.scrollTo = () => {}; w.print = () => {}; } });
  await new Promise(r => setTimeout(r, 300));
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)];
  q('.tab[data-tab=year]').click(); await new Promise(r => setTimeout(r, 60));
  return { dom, w, doc, q, qa, errs, store: wld.store, SET: () => JSON.parse(wld.store.settings) };
};
(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + JSON.stringify(extra) : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const txt = el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim();

  // ---------- 1. roadmap: Fit by default for an old saved 'year' ----------
  let W = await boot({ roadZoom: 'year' });
  let { q, qa } = W;
  const pressed = () => (q('[data-act=road-zoom][aria-pressed=true]') || {}).dataset;
  ok('roadmap switch is Fit / Year / 6 months / 3 months', qa('[data-act=road-zoom]').map(b => b.textContent).join('|') === 'Fit|Year|6 months|3 months');
  ok('an old saved "year" (never picked by hand) opens on Fit when the goals do not span the year', pressed() && pressed().z === 'fit', pressed());
  const fit = W.w.__gcTest.roadFitRange([{ startDay: day(-6), deadline: day(53) }, { startDay: day(-2), deadline: day(22) }], day(0));
  ok('Fit range: a few days before the first start to a few days after the last deadline', fit[0] < day(-6) && fit[0] >= day(-12) && fit[1] > day(53) && fit[1] <= day(60), fit);
  ok('Fit range: today is pulled in when it is close, short goals get at least six weeks', (() => { const a = W.w.__gcTest.roadFitRange([{ startDay: day(10), deadline: day(14) }], day(0)); return a[0] <= day(0) && (new Date(a[1]) - new Date(a[0])) / 86400000 >= 41; })());
  ok('Fit range: nothing with dates means no Fit', W.w.__gcTest.roadFitRange([], day(0)) === null);
  ok('the header names the range (it crosses into the next year when the goals do)', /\d{4}/.test(txt(q('.rm-range'))) && (day(53).slice(0, 4) === day(0).slice(0, 4) || txt(q('.rm-range')).indexOf(day(53).slice(0, 4)) >= 0), txt(q('.rm-range')));
  ok('no earlier / later arrows in Fit', !q('[data-act=road-prev]'));
  const bw = id => parseFloat(q('.rm-row[data-id=' + id + '] .rm-bar').style.width);
  ok('bars are readable: the long goal takes most of the width', bw('p1') > 70, bw('p1'));
  ok('today line inside the track, labelled', !!q('.rm-lines .rm-today') && /Today/.test(txt(q('.rm-today'))) && parseFloat(q('.rm-today').style.left) > 0 && parseFloat(q('.rm-today').style.left) < 30, q('.rm-today') && q('.rm-today').style.left);
  ok('names sit in their own column: one per row, full name on hover', qa('.rm-row').length === 4 && qa('.rm-row').every(r => { const n = r.querySelector('.rm-name'); return n && n.title && txt(n.querySelector('.rm-nt')) === n.title; }));
  ok('the long name is whole in the title, the bar only carries the percent', q('.rm-row[data-id=p1] .rm-name').title === 'Reach B2 level in Spanish before the trip to Madrid' && /^\d+%$/.test(txt(q('.rm-row[data-id=p1] .rm-bar span'))), txt(q('.rm-row[data-id=p1] .rm-bar')));
  ok('each row says what it is to a screen reader', /Reach B2.*% done$/.test(q('.rm-row[data-id=p1]').getAttribute('aria-label')));
  const ms1 = qa('.rm-row[data-id=p1] .rm-ms');
  ok('two sub-goals two days apart share one diamond that lists both', ms1.length === 2 && ms1[0].classList.contains('multi') && /Finish B1 review/.test(ms1[0].getAttribute('data-r9tip')) && /First mock exam/.test(ms1[0].getAttribute('data-r9tip')) && !ms1[1].classList.contains('multi'), ms1.map(m => m.getAttribute('data-r9tip'))); // r9: the list is in the tip (data-r9tip), not a title
  ok('the roadmap is not forced wider than the card (no min-width)', !/\.rm-months, \.rm-body \{ min-width/.test(html) && !q('.rm.wide'));
  ok('month labels: one column per month in view', qa('.rm-months span').length >= 2 && qa('.rm-months span').length <= 4, qa('.rm-months span').length);
  q('[data-act=road-zoom][data-z=year]').click(); await wait(80);
  ok('picking Year shows 12 months and remembers it was picked', qa('.rm-months span').length === 12 && W.SET().roadZoom === 'year' && W.SET().roadPick === true && pressed().z === 'year');
  ok('in the year view a narrow bar puts its percent outside, next to the bar', !!q('.rm-row[data-id=p2] .rm-lbl') && !q('.rm-row[data-id=p2] .rm-bar span'));
  q('[data-act=road-zoom][data-z=fit]').click(); await wait(80);
  ok('picking Fit saves "fit"', W.SET().roadZoom === 'fit' && pressed().z === 'fit');
  ok('no script errors (world 1)', W.errs.length === 0, W.errs);

  // ---------- 2. quarter focus: one calm line, no red card ----------
  const focus = q('.yr-focus');
  ok('the quarter focus is a normal card', !!focus && !focus.classList.contains('alert-card') && !q('.yr-2 .alert-card'));
  // round 9: the "N goals active this quarter" advice is shown once, on Goals, not repeated in this card
  ok('more than three goals: no advice line here (r9), no red', !q('.yr-focus .yr-note') && !/goals are active this quarter/.test(txt(q('.yr-focus'))) && !q('.yr-focus .danger'));
  ok('the status pills and Park buttons stay', qa('.yr-focus .qf-row').length === 4 && qa('.yr-focus .qf-row [data-act=toggle-park]').length === 4 && qa('.yr-focus .qf-row .badge').length === 4);
  ok('the warning colour is amber, not red', /\.yr-note svg \{ color: var\(--amber\)/.test(html));

  // ---------- 3. month plan ----------
  const row = id => q('[data-mp=' + id + ']').closest('.mp-row');
  // the month plan counts only THIS month: on the 1st or 2nd, the time logged 1–2 days ago belongs to last month
  const inM = n => day(-n).slice(0, 7) === day(0).slice(0, 7), fm = m => { const hh = Math.floor(m / 60), mm = m % 60; return (hh ? hh + 'h' : '') + (hh && mm ? ' ' : '') + (mm ? mm + 'm' : '') || '0m'; };
  const p1m = 90 + (inM(2) ? 60 : 0), p2m = inM(1) ? 60 : 0;
  ok('a planned goal shows a bar of logged against planned', !!row('p1').querySelector('.bar .fill') && txt(row('p1').querySelector('.mp-n')).indexOf(fm(p1m) + ' of 12h') >= 0, txt(row('p1')));
  ok('no plan: no empty bar, just the logged time', !row('p2').querySelector('.bar') && (p2m ? txt(row('p2').querySelector('.mp-n')).indexOf(fm(p2m) + ' logged') >= 0 : /Nothing logged/.test(txt(row('p2')))), txt(row('p2')));
  ok('no plan and nothing logged says so plainly', /Nothing logged/.test(txt(row('p3'))));
  ok('a small Plan box in its own column', !!row('p1').querySelector('label.mp-in input[type=number]') && /Plan/.test(txt(row('p1').querySelector('.mp-in'))));
  ok('a clear total line', /Total/.test(txt(q('.mp-tot'))) && txt(q('.mp-tot')).indexOf(fm(p1m + p2m) + ' logged of 12h planned') >= 0, txt(q('.mp-tot')));
  ok('the two cards stretch to the same height', /\.yr-2 \{[^}]*align-items: stretch/.test(html));
  const inp = q('[data-mp=p2]'); inp.value = '8'; inp.dispatchEvent(new W.w.Event('change', { bubbles: true })); await wait(80);
  ok('typing a plan still saves it in the goal (same format as before)', JSON.parse(W.store.goal_p2).monthPlan[day(0).slice(0, 7)] === 8 && !!row('p2').querySelector('.bar'));

  // ---------- 4. time squares ----------
  ok('the time squares have their own grid class (no clash with the hours/minutes box)', !!q('.hm-g') && !q('.hm-wrap .hm') && /\.hm-g \{ display: grid/.test(html));
  const cells = qa('.hm-g .hm-c');
  // round 9: the squares start at the first recorded day, or 6 months back when that is shorter (all time here is this week)
  const hmFrom = W.w.__gcTest.r9HeatFrom([day(-2)], +day(0).slice(0, 4)), hmDays = Math.round((new Date(+day(0).slice(0, 4), 11, 31) - new Date(+hmFrom.slice(0, 4), +hmFrom.slice(5, 7) - 1, +hmFrom.slice(8))) / 86400000) + 1;
  ok('one square per day from the start of the range to 31 December, plus the days before it in the first week (r9)', cells.filter(c => !c.classList.contains('out')).length === hmDays && hmDays <= 366 && cells.filter(c => c.classList.contains('out')).length < 7, [cells.length, hmFrom, hmDays]);
  // time is on today (1.5 h), yesterday (1 h) and the day before (1 h): on 1 and 2 January only the days of this year count
  const hmIn = [[0, 90], [-1, 60], [-2, 60]].filter(e => day(e[0]).slice(0, 4) === day(0).slice(0, 4)), hmMin = hmIn.reduce((s, e) => s + e[1], 0);
  ok('the days with time are coloured, today is marked', cells.filter(c => /\bl[1-4]\b/.test(c.className)).length === hmIn.length && !!q('.hm-g .hm-c.now'));
  const wd = qa('.hm-wd span').map(s => s.textContent);
  ok('weekday names on rows 1, 3 and 5 (Mon, Wed, Fri with Monday weeks)', wd.length === 7 && wd.filter(Boolean).length === 3 && /Mon/.test(wd[0]) && /Wed/.test(wd[2]) && /Fri/.test(wd[4]), wd);
  ok('month names line up with the week columns', q('.hm-mo').style.gridTemplateColumns.indexOf('repeat(' + Math.ceil(cells.length / 7) + ',') === 0, q('.hm-mo').style.gridTemplateColumns);
  ok('empty days are lighter than the old track colour', /\.hm-c \{[^}]*background: color-mix\(in srgb, var\(--text-color, #222\) 6%/.test(html));
  ok('the summary line stays', txt(q('.hm-wrap').parentNode).indexOf(Math.floor(hmMin / 60) + 'h 30m on ' + hmIn.length + ' day' + (hmIn.length === 1 ? '' : 's') + '.') >= 0, txt(q('.hm-wrap').parentNode));
  ok('only phones scroll the squares sideways', /@media \(max-width: 700px\) \{ \.hm-in \{[^}]*min-width: 640px/.test(html) && !/\.hm-in \{ min-width: 700px/.test(html));
  W.dom.window.close();

  // ---------- 5. other saved values still work ----------
  W = await boot({ roadZoom: '6m' }); ({ q, qa } = W);
  ok('a saved "6m" still opens on 6 months', qa('.rm-months span').length === 6 && pressed().z === '6m' && !!q('[data-act=road-prev]'));
  W.dom.window.close();
  W = await boot({ roadZoom: 'year', roadPick: true }); ({ q, qa } = W);
  ok('Year picked by hand stays Year', qa('.rm-months span').length === 12 && pressed().z === 'year');
  W.dom.window.close();
  W = await boot({ roadZoom: 'fit' }); ({ q, qa } = W);
  ok('a saved "fit" opens on Fit', pressed().z === 'fit' && W.SET().roadZoom === 'fit');
  W.dom.window.close();
  W = await boot({ roadZoom: 'week' }); ({ q, qa } = W);
  ok('a broken value falls back to the default (fits the goals)', pressed().z === 'fit');
  W.dom.window.close();
  // goals that cover the whole year: the default stays the year view
  const longGoals = shortGoals(); longGoals.p1.startDay = day(-200); longGoals.p1.deadline = day(200);
  W = await boot({}, longGoals); ({ q, qa } = W);
  ok('goals that span the year open on Year, Fit is still offered', pressed().z === 'year' && !!q('[data-act=road-zoom][data-z=fit]'));
  ok('no script errors (other worlds)', W.errs.length === 0, W.errs);
  W.dom.window.close();
  // no goal with dates: no Fit button
  W = await boot({}, { p4: { ongoing: true, startDay: day(-20), milestones: [], measure: { type: 'hours', total: 0, weekly: 7 } } }); ({ q, qa } = W);
  ok('no dated goal: no Fit button', !q('[data-act=road-zoom][data-z=fit]'));
  W.dom.window.close();

  console.log(fail ? fail + ' FAILED' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
