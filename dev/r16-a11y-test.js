// Round 16 Q3: an accessibility check of the plugin pages without a browser (jsdom only). It renders every page and a few
// dialogs with realistic data and looks for: buttons without a name, fields without a label, clickable things the keyboard
// cannot reach, focus styles that were switched off, charts without a text alternative, and the colour contrast of the text
// colours (computed from the plugin's own colour formulas) in the Paper (light), Aurora (dark) and Lion (dark gold) looks.
// usage: node r16-a11y-test.js <index.html> [--list]
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8'), LIST = process.argv.includes('--list');
const d = new Date(); const ld = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return ld(x); };
const M = 60000, H = 3600000, T0 = day(0);
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 0, timeSpent: 0, isDone: false, projectId: 'gM', tagIds: [], subTaskIds: [], created: 1 }, o);
const doneAt = n => { const x = new Date(d); x.setDate(x.getDate() + n); x.setHours(12, 0, 0, 0); return x.getTime(); };
const tasks = [
  T('m1', 'Analiza: seria 3', { isDone: true, doneOn: doneAt(-1), timeEstimate: 40 * M, timeSpent: 60 * M, timeSpentOnDay: { [day(-1)]: 60 * M }, dueDay: day(-1) }),
  T('m2', 'Limite', { timeEstimate: 45 * M, dueDay: T0, notes: 'See https://example.com' }),
  T('m3', 'Overdue one', { timeEstimate: 30 * M, dueDay: day(-2) }),
  T('m4', 'Timed', { timeEstimate: 30 * M, dueWithTime: new Date(T0 + 'T15:00:00').getTime(), dueDay: T0 }),
  T('m5', 'Later', { timeEstimate: 60 * M, dueDay: day(3) }),
  T('s1', 'Vocabular', { projectId: 'gS', isDone: true, doneOn: doneAt(0), timeSpent: 45 * M, timeSpentOnDay: { [T0]: 45 * M }, dueDay: T0 }),
  T('s2', 'Lectura', { projectId: 'gS', timeEstimate: 30 * M }),
  T('i1', 'Inbox thing', { projectId: 'INBOX_PROJECT' }),
];
const P = (id, title, c) => ({ id, title, theme: { primary: c } });
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, P('gM', 'Matematica', '#3f51b5'), P('gS', 'Spaniolă B1', '#e91e63')];
const store = {
  settings: JSON.stringify({ weekStart: 1, lastReviewDay: day(-8), shifts: { weekly: [{ wd: d.getDay(), from: '17:00', to: '21:00' }] }, myLines: { on: true, lines: ['Small steps.'] } }),
  goal_gM: JSON.stringify({ startDay: day(-60), deadline: day(40), milestones: [{ id: 'ms1', title: 'Seria 3', date: day(-3) }, { id: 'ms2', title: 'Mock exam', date: day(20) }], measure: { type: 'hours', total: 60, weekly: 6 }, priority: 1, results: [{ id: 'r1', date: day(-5), value: 7, max: 10 }] }),
  goal_gS: JSON.stringify({ startDay: day(-30), deadline: day(90), milestones: [], measure: { type: 'tasks', total: 0, weekly: 3 }, priority: 2 }),
};
const api = {
  getTasks: async () => tasks.map(t => JSON.parse(JSON.stringify(t))), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: T0, startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; }, updateTask: async () => {}, addTask: async () => 'x', addProject: async () => 'p',
  deleteTask: async () => {}, startTracking: async () => {}, notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};

// ---------- colours: the plugin's own formulas, evaluated for each look ----------
const hex = s => { s = s.replace('#', ''); if (s.length === 3) s = s.split('').map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)).concat([1]); };
function parseColor(s) {
  s = s.trim(); if (s === 'transparent') return [0, 0, 0, 0]; if (s[0] === '#') return hex(s);
  const m = /^rgba?\(([^)]+)\)$/.exec(s); if (m) { const p = m[1].split(',').map(x => parseFloat(x)); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
  if (s === '#fff' || s === 'white') return [255, 255, 255, 1]; if (s === 'black') return [0, 0, 0, 1];
  throw new Error('colour ' + s);
}
// split on top-level commas
const splitTop = s => { const out = []; let dpt = 0, cur = ''; for (const c of s) { if (c === '(') dpt++; if (c === ')') dpt--; if (c === ',' && !dpt) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map(x => x.trim()); };
function evalColor(expr, vars) {
  expr = expr.trim();
  if (expr.startsWith('var(')) { const inner = expr.slice(4, -1), [name, ...fb] = splitTop(inner); if (vars[name] != null) return evalColor(vars[name], vars); if (fb.length) return evalColor(fb.join(','), vars); throw new Error('no ' + name); }
  if (expr.startsWith('color-mix(')) {
    const [, a, b] = splitTop(expr.slice(10, -1)); // in srgb, A p%, B [q%]
    const pa = /\s(\d+(?:\.\d+)?)%$/.exec(a), pb = /\s(\d+(?:\.\d+)?)%$/.exec(b);
    let wa = pa ? +pa[1] / 100 : null, wb = pb ? +pb[1] / 100 : null; if (wa == null && wb == null) wa = wb = 0.5; else if (wa == null) wa = 1 - wb; else if (wb == null) wb = 1 - wa;
    const ca = evalColor(pa ? a.slice(0, pa.index) : a, vars), cb = evalColor(pb ? b.slice(0, pb.index) : b, vars);
    const al = ca[3] * wa + cb[3] * wb; if (!al) return [0, 0, 0, 0];
    return [0, 1, 2].map(i => (ca[i] * ca[3] * wa + cb[i] * cb[3] * wb) / al).concat([al]); // premultiplied, as CSS does
  }
  return parseColor(expr);
}
const over = (c, bg) => [0, 1, 2].map(i => c[i] * c[3] + bg[i] * (1 - c[3])).concat([1]);
const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// the looks: host values from src/assets/themes/my-paper.css, my-aurora.css, my-lion.css (+ _css-variables.scss defaults)
const LOOKS = {
  'Paper (light)': { dark: 0, bgs: { card: '#ffffff', page: '#faf7f2' }, v: { '--c-primary': '#b8441a', '--c-contrast': '#ffffff', '--text-color': '#292524', '--text-color-muted': 'rgba(41, 37, 36, 0.76)' } },
  'Aurora (dark)': { dark: 1, bgs: { card: '#17142a', page: '#0d0b1a' }, v: { '--c-primary': '#8b5cf6', '--c-contrast': '#ffffff', '--text-color': '#ecebff', '--text-color-muted': 'rgba(225, 222, 255, 0.62)' } },
  'Lion (dark gold)': { dark: 1, bgs: { card: '#1a1712', page: '#0b0a08' }, v: { '--c-primary': '#d4a843', '--c-contrast': '#0b0a08', '--text-color': '#efe6d2', '--text-color-muted': 'rgba(239, 230, 210, 0.7)' } },
};
const HOST_DEF = { '--color-danger': '#f44336', '--color-warning': '#ff9800', '--color-success': '#4caf50' };

(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && (!c || LIST) ? '  ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  await wait(700);
  const w = dom.window, doc = w.document, errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s);
  const tab = async t => { const b = q('.tab[data-tab=' + t + ']'); if (b) b.click(); else { await tab('goals'); const l = q('#view [data-act=go-tab][data-t=' + t + ']'); if (l) l.click(); } await wait(90); };
  const desc = el => { const s = el.outerHTML.replace(/\s+/g, ' '); return s.slice(0, 140); };

  // ---------- page scans ----------
  const FOCUSABLE = 'button,a[href],input,select,textarea,summary,[tabindex]';
  const name = el => (el.getAttribute('aria-label') || '').trim() || (el.getAttribute('aria-labelledby') ? 'x' : '') || (el.textContent || '').replace(/\s+/g, ' ').trim() || (el.querySelector('img[alt]') ? 'img' : '');
  const labelled = el => (el.getAttribute('aria-label') || '').trim() || el.getAttribute('aria-labelledby') || el.closest('label') || (el.id && doc.querySelector('label[for="' + el.id + '"]'));
  const shown = el => !el.closest('[hidden]') && !(el.closest('details:not([open])') && !el.matches('summary')) && el.type !== 'hidden';
  const issues = { button: {}, field: {}, keyboard: {}, svg: {} };
  const add = (k, where, el) => { const key = desc(el).replace(/data-(id|day|kid|sel|done|sched|task|i|sg)="[^"]*"/g, '').replace(/>[^<]*</g, '><'); (issues[k][key] = issues[k][key] || { where: new Set(), ex: desc(el) }).where.add(where); };
  function scan(where, root) {
    root.querySelectorAll('button, [role=button], [role=menuitem], [role=tab]').forEach(b => { if (shown(b) && !name(b)) add('button', where, b); });
    root.querySelectorAll('input, select, textarea').forEach(i => { if (shown(i) && !labelled(i)) add('field', where, i); });
    root.querySelectorAll('[data-act]').forEach(el => { if (!shown(el)) return; if (el.matches(FOCUSABLE + ',label,option') || el.closest('button,a[href],label')) return;
      if (el.closest('[aria-hidden="true"]')) return; /* a mouse-only shortcut hidden from screen readers (the same action has a button) */ add('keyboard', where, el); });
    root.querySelectorAll('svg').forEach(s => {
      if (s.matches('.ic') || s.closest('[aria-hidden="true"]') || s.getAttribute('aria-hidden') === 'true') return;
      if ((s.getAttribute('role') === 'img' && (s.getAttribute('aria-label') || s.getAttribute('aria-labelledby'))) || s.querySelector(':scope > title')) return;
      const p = s.closest('[role=img][aria-label], [aria-label], figure'); if (p && p !== doc.body) return;
      if (s.closest('button, [role=button]')) return; // part of a named control
      add('svg', where, s);
    });
  }
  const view = q('#view');
  for (const t of ['today', 'goals', 'calendar', 'year', 'progress', 'review', 'guide', 'settings', 'planner', 'history']) { await tab(t); scan(t, doc.body); }
  await tab('calendar'); const mb = q('[data-act=cal-mode]:not(.on), [data-act=cal-view]:not(.on)'); if (mb) { mb.click(); await wait(80); scan('calendar (other view)', doc.body); }
  await tab('goals'); const gc = q('.goal-card[data-id=gM]'); if (gc) { gc.click(); await wait(100); scan('goal page', doc.body); }
  const dlg = async (where, sel) => { const b = q(sel); if (!b) { console.log('--   no ' + sel + ' for ' + where); return; } b.click(); await wait(80); const m = q('.modal'); if (m) scan(where, m); doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(40); };
  await dlg('goal menu', '[data-act=goal-menu]');
  await tab('today'); await dlg('day dialog', '[data-act=add-day]');
  await tab('review'); await dlg('report dialog', '[data-act=r16-report]');
  await tab('goals'); await dlg('new goal', '[data-act=new-goal]');
  const sum = k => Object.values(issues[k]);
  const show = k => sum(k).slice(0, LIST ? 99 : 6).map(x => '\n       [' + [...x.where].join(', ') + '] ' + x.ex).join('');
  ok('every button has a name (text or aria-label)', !sum('button').length, sum('button').length + ' kinds' + show('button'));
  ok('every field has a label', !sum('field').length, sum('field').length + ' kinds' + show('field'));
  ok('every clickable thing can be reached with the keyboard', !sum('keyboard').length, sum('keyboard').length + ' kinds' + show('keyboard'));
  ok('every chart has a text alternative', !sum('svg').length, sum('svg').length + ' kinds' + show('svg'));

  // ---------- focus styles ----------
  const css = [...doc.querySelectorAll('style')].map(s => s.textContent).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = []; css.replace(/([^{}]+)\{([^{}]*)\}/g, (m0, sel, body) => { rules.push({ sel: sel.trim(), body }); return ''; });
  const ring = rules.filter(r => /:focus-visible/.test(r.sel) && /outline:\s*2px/.test(r.body));
  ok('a visible focus ring for buttons, fields and role=button', ['button', 'input', 'select', 'textarea', '[role=button]'].every(x => ring.some(r => r.sel.split(',').some(s => s.trim().startsWith(x + ':focus-visible') || s.trim() === ':focus-visible'))));
  const off = rules.filter(r => /:focus(?!-within)/.test(r.sel) && /outline:\s*(none|0)\b/.test(r.body) && !/box-shadow|border-color|background|text-decoration/.test(r.body))
    .filter(r => !rules.some(o => o !== r && /:focus/.test(o.sel) && /box-shadow|outline:\s*2px/.test(o.body) && r.sel.split(',').every(s => o.sel.indexOf(s.trim().replace(/:focus(-visible)?/, '')) >= 0)));
  ok('no focus style switched off without a replacement', !off.length, off.map(r => r.sel.slice(0, 100)).join(' | '));

  // ---------- contrast ----------
  const rootVars = {}; rules.filter(r => /^:root$/.test(r.sel)).forEach(r => r.body.split(';').forEach(p => { const i = p.indexOf(':'); if (i > 0) rootVars[p.slice(0, i).trim()] = p.slice(i + 1).replace(/\/\*.*?\*\//g, '').trim(); }));
  const darkFix = rules.filter(r => /^:root\[data-dark="1"\]/.test(r.sel) && /color:\s*var\(--pri-ink\)/.test(r.body));
  const TEXT = { 'text': '--text-color', 'muted text': '--text-color-muted', 'accent text (links, today, on)': '--pri', 'readable accent (--pri-ink)': '--pri-ink', 'late (amber) text': '--late-ink', 'done (green) text': '--ok-ink', 'red text': '--danger-ink' };
  const redRule = rules.find(r => /(^|,)\s*\.danger\s*$/.test(r.sel.split(',').pop()) && /color:/.test(r.body) && /\.danger\{|\.danger$/.test(r.sel)) ;
  const lastDanger = rules.filter(r => r.sel.split(',').map(s => s.trim()).indexOf('.danger') >= 0 && /(^|;)\s*color:/.test(r.body)).pop();
  for (const [look, L] of Object.entries(LOOKS)) {
    const vars = Object.assign({}, HOST_DEF, rootVars, L.v);
    const bad = [];
    for (const [label, tok] of Object.entries(TEXT)) {
      if (tok === '--pri' && L.dark && darkFix.length) continue; // dark looks use --pri-ink for accent text (round 16)
      const c = evalColor('var(' + tok + ')', vars);
      for (const [bn, bg] of Object.entries(L.bgs)) { const r = ratio(over(c, hex(bg)), hex(bg)); if (r < 4.5) bad.push(label + ' on ' + bn + ' ' + r.toFixed(2)); }
    }
    const dg = lastDanger ? /var\((--[\w-]+)\)/.exec(lastDanger.body)[1] : '--danger';
    const dc = evalColor('var(' + dg + ')', vars); if (ratio(over(dc, hex(L.bgs.card)), hex(L.bgs.card)) < 4.5) bad.push('.danger (' + dg + ') on card ' + ratio(over(dc, hex(L.bgs.card)), hex(L.bgs.card)).toFixed(2));
    const btnDark = rules.filter(r => /^:root\[data-dark="1"\] \.btn-primary/.test(r.sel) && /background:/.test(r.body)).pop();
    const pri = evalColor(L.dark && btnDark ? /background:\s*([^;]+)/.exec(btnDark.body)[1] : 'var(--pri)', vars), on = evalColor('var(--pri-on)', vars), rb = ratio(on, pri); if (rb < 4.5) bad.push('label on accent buttons ' + rb.toFixed(2));
    ok('contrast ≥ 4.5:1 for text colours in ' + look, !bad.length, bad.length ? bad.join('; ') : '');
    if (LIST) for (const [label, tok] of Object.entries(TEXT)) { const c = evalColor('var(' + tok + ')', vars); console.log('       ' + label.padEnd(32) + Object.entries(L.bgs).map(([bn, bg]) => bn + ' ' + ratio(over(c, hex(bg)), hex(bg)).toFixed(2)).join('  ')); }
  }
  // white text or marks fixed on the accent colour (unreadable on Lion's gold): the label colour --pri-on must be used
  const whiteOnPri = rules.filter(r => /background(-color)?:\s*var\(--pri\)/.test(r.body) && /(^|;)\s*color:\s*#fff/.test(r.body))
    .filter(r => !rules.some(o => o !== r && /color:\s*var\(--pri-on\)/.test(o.body) && r.sel.split(',').every(s => o.sel.split(',').map(x => x.trim()).indexOf(s.trim()) >= 0)));
  ok('no white text fixed on the accent colour', !whiteOnPri.length, whiteOnPri.map(r => r.sel).join(' | '));
  ok('no errors', !errs.length, errs);
  console.log(fail ? fail + ' FAILED' : 'all passed');
  process.exit(fail ? 1 : 0);
})();
