// Safe saves: one durable write path for synced data (outbox in localStorage, retry with backoff, one status line,
// replay on the next start without overwriting newer data from another device), the in-memory retry for task writes,
// the render safety net, the action guard and the startup self-check.
// usage: node safe-saves-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const file = process.argv[2]; const html = fs.readFileSync(file, 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const H = 3600000;
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: H, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Spanish B2', theme: { primary: '#e91e63' } }, { id: 'p2', title: 'Pass the exam', theme: { primary: '#2196f3' } }];
const baseStore = () => ({
  settings: JSON.stringify({ dailyLimitMin: 120, weekendLimitMin: 120, weekStart: 1, roadZoom: 'year' }),
  goal_p1: JSON.stringify({ deadline: day(30), startDay: day(-10), milestones: [{ id: 'm1', title: 'Unit 1', date: day(10) }], taskMs: {}, measure: { type: 'tasks', total: 0, weekly: 0 }, priority: 1 }),
  goal_p2: JSON.stringify({ deadline: day(40), startDay: day(-5), milestones: [], taskMs: {}, measure: { type: 'hours', total: 20, weekly: 3 }, priority: 2 }),
});
const wait = ms => new Promise(r => setTimeout(r, ms));
// ctl.persist: 'ok' | 'throw' | 'hang' | number (fail that many times, then work); ctl.task the same for updateTask/addTask
const mkEnv = (store, tasks) => {
  const ctl = { persist: 'ok', task: 'ok', persistCalls: 0, taskCalls: 0, loadThrow: {} };
  const fail = (mode, n) => mode === 'throw' || (typeof mode === 'number' && n <= mode);
  const api = {
    getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })),
    getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => { if (ctl.loadThrow[k]) throw new Error('API call timeout'); return store[k] || null; },
    persistDataSynced: (s, k) => { ctl.persistCalls++; if (ctl.persist === 'hang') return new Promise(() => {}); if (fail(ctl.persist, ctl.persistCalls)) return Promise.reject(new Error('API call timeout')); store[k] = s; return Promise.resolve(); },
    updateTask: async (id, ch) => { ctl.taskCalls++; if (fail(ctl.task, ctl.taskCalls)) throw new Error('API call timeout'); Object.assign(tasks.find(t => t.id === id), ch); },
    addTask: async o => { ctl.taskCalls++; const t = T('n' + tasks.length, o.title, { projectId: o.projectId || null, parentId: o.parentId || null, created: Date.now() }); if (ctl.task === 'arrive-then-throw') { tasks.push(t); ctl.task = 'ok'; throw new Error('API call timeout'); } if (fail(ctl.task, ctl.taskCalls)) throw new Error('API call timeout'); tasks.push(t); return t.id; },
    deleteTask: async id => { const i = tasks.findIndex(t => t.id === id); if (i >= 0) tasks.splice(i, 1); },
    notify: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
  };
  return { api, ctl };
};
const boot = async (env, ls) => {
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) {
    w.PluginAPI = env.api; w.scrollTo = () => {}; w.print = () => {}; w.console.error = () => {};
    Object.keys(ls || {}).forEach(k => w.localStorage.setItem(k, ls[k]));
  } });
  await wait(350);
  const w = dom.window, s = w.__gcTest.safe;
  Object.assign(s.cfg, { delays: [40, 40, 40, 40, 60], cutMs: 500, softMs: 120, guardMs: 250, savedMs: 150 });
  return dom;
};
const lsDump = w => { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; };

(async () => {
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined && !c ? '  ' + extra : '')); };
  const kit = w => { const doc = w.document; return { doc, q: s => doc.querySelector(s), qa: s => [...doc.querySelectorAll(s)], txt: el => (el ? el.textContent : '').replace(/\s+/g, ' ').trim(), t: w.__gcTest }; };
  const line = w => { const el = w.document.getElementById('gc-safe'); return el && !el.hidden ? el.textContent.replace(/\s+/g, ' ').trim() : ''; };
  const tab = async (w, n) => { w.document.querySelector('.tab[data-tab=' + n + ']').click(); await wait(40); };

  // ---------- static: every synced write goes through the one function ----------
  const calls = html.split('API.persistDataSynced(').length - 1;
  const fnStart = html.indexOf('function obCall('), fnEnd = html.indexOf('\n  }', fnStart), at = html.indexOf('API.persistDataSynced(');
  ok('static: exactly one API.persistDataSynced( call in the page', calls === 1, calls);
  ok('static: and it is inside obCall (the one write path)', fnStart > 0 && at > fnStart && at < fnEnd);
  ok('static: the save functions use persistSynced', /function saveSettings\(\)[\s\S]{0,300}persistSynced\('settings'/.test(html) && /function saveGoal\(pid\)[\s\S]{0,600}persistSynced\(goalKey\(pid\)/.test(html) && /function saveTemplates\(arr\)[\s\S]{0,300}persistSynced\('templates'/.test(html) && /persistSynced\('trash'/.test(html) && /persistSynced\(k, json/.test(html));
  ok('static: no "Could not save: …" toast left', !/toast\('Could not save[^']*'/.test(html));
  ok('static: the version in the report matches manifest.json', html.indexOf("SAFE_VER = '" + JSON.parse(fs.readFileSync(path.join(path.dirname(file), 'manifest.json'), 'utf8')).version + "'") > 0);

  // ---------- 1. a failing save is kept, retried, and finally saved (real path: roadmap zoom → saveSettings) ----------
  {
    const store = baseStore(), env = mkEnv(store, [T('a', 'Grammar', { dueDay: day(0) })]);
    const dom = await boot(env); const w = dom.window, { q, t } = kit(w);
    await tab(w, 'year');
    env.ctl.persist = 'throw';
    const z = q('[data-act=road-zoom][data-z="6m"]'); ok('1 the roadmap zoom button is there', !!z);
    z.click(); await wait(30);
    const ob = t.safe.outbox();
    ok('1 the failed write waits in the outbox (localStorage gcOutbox)', !!ob.settings && JSON.parse(ob.settings.json).roadZoom === '6m' && !!JSON.parse(w.localStorage.getItem('gcOutbox')).settings);
    ok('1 the entry has ts, gen and the base it was made on', typeof ob.settings.ts === 'number' && ob.settings.gen > 0 && ob.settings.base === t.safe.hash(baseStore().settings));
    ok('1 one calm status line: "Not saved yet — retrying…" with Retry', /^Not saved yet — retrying…\s*Retry$/.test(line(w)), line(w));
    ok('1 the error text is in the tooltip', /API call timeout/.test(w.document.getElementById('gc-safe').title));
    ok('1 no toast about it', !/Could not save/.test(kit(w).txt(q('#toast-root'))));
    ok('1 the screen keeps the change', t.r3.set().roadZoom === '6m');
    const c0 = env.ctl.persistCalls; await wait(200);
    ok('1 it retries on its own (backoff)', env.ctl.persistCalls > c0, env.ctl.persistCalls - c0);
    ok('1 the app still has the old value while it fails', JSON.parse(store.settings).roadZoom === 'year');
    env.ctl.persist = 'ok'; await wait(120);
    ok('1 once the app answers it is saved', JSON.parse(store.settings).roadZoom === '6m');
    ok('1 the outbox is empty again', !Object.keys(t.safe.outbox()).length && w.localStorage.getItem('gcOutbox') === null);
    ok('1 "Saved" shows briefly', line(w) === 'Saved', line(w));
    await wait(250);
    ok('1 then the line hides', line(w) === '');
    // two quick writes while failing: only the newest goes out
    env.ctl.persist = 'throw';
    t.r3.set().roadZoom = '3m'; await t.safe.persist('settings', JSON.stringify(t.r3.set()));
    t.r3.set().roadZoom = 'fit'; await t.safe.persist('settings', JSON.stringify(t.r3.set()));
    ok('1 latest value per key wins in the outbox', Object.keys(t.safe.outbox()).length === 1 && JSON.parse(t.safe.outbox().settings.json).roadZoom === 'fit');
    env.ctl.persist = 'ok'; w.dispatchEvent(new w.Event('online')); await wait(60);
    ok('1 "online" sends it right away', JSON.parse(store.settings).roadZoom === 'fit' && !Object.keys(t.safe.outbox()).length);
    dom.window.close();
  }

  // ---------- 2. succeeds after N tries ----------
  {
    const store = baseStore(), env = mkEnv(store, [T('a', 'Grammar')]);
    const dom = await boot(env); const w = dom.window, { t } = kit(w);
    env.ctl.persistCalls = 0; env.ctl.persist = 3;
    const g = JSON.parse(store.goal_p1); g.why = 'changed';
    const r = await t.safe.persist('goal_p1', JSON.stringify(g));
    ok('2 the caller is told the change is kept (not lost)', r === true);
    await wait(500);
    ok('2 saved after 3 failures (4 calls)', JSON.parse(store.goal_p1).why === 'changed' && env.ctl.persistCalls >= 4, env.ctl.persistCalls);
    ok('2 nothing left waiting', !Object.keys(t.safe.outbox()).length);
    dom.window.close();
  }

  // ---------- 3. a hanging call (cut off from the app): guard timeout, the cut-off line after 60 s, replay after reload ----------
  let carried = null;
  {
    const store = baseStore(), env = mkEnv(store, [T('a', 'Grammar')]);
    const dom = await boot(env); const w = dom.window, { t } = kit(w);
    env.ctl.persist = 'hang';
    const t0 = Date.now(); t.r3.set().roadZoom = '3m';
    const r = await t.safe.persist('settings', JSON.stringify(t.r3.set()));
    ok('3 a hanging save does not hold the screen (soft wait)', r === true && Date.now() - t0 < 1000, Date.now() - t0);
    await wait(300);
    ok('3 after the guard timeout: "Not saved yet — retrying…"', /^Not saved yet — retrying…/.test(line(w)), line(w));
    await wait(450);
    ok('3 after the cut-off time: the Reload line', /^The page lost its connection to the app\. Your changes are kept — Reload to save them\.\s*Reload$/.test(line(w)), line(w));
    ok('3 it has a Reload button', !!w.document.querySelector('#gc-safe [data-safe=reload]'));
    carried = lsDump(w);
    ok('3 the change is in localStorage for the next start', !!JSON.parse(carried.gcOutbox).settings);
    dom.window.close();
    // reload: same app data, outbox present → the screen shows the change and it is sent
    const env2 = mkEnv(store, [T('a', 'Grammar')]);
    const dom2 = await boot(env2, carried); const w2 = dom2.window, k2 = kit(w2);
    ok('3 after reload the screen shows the kept change', k2.t.r3.set().roadZoom === '3m', k2.t.r3.set().roadZoom);
    await wait(150);
    ok('3 after reload it is saved to the app', JSON.parse(store.settings).roadZoom === '3m');
    ok('3 and the outbox is empty', !Object.keys(k2.t.safe.outbox()).length && w2.localStorage.getItem('gcOutbox') === null);
    dom2.window.close();
  }

  // ---------- 4. stale entry vs newer value from another device: no overwrite, goes to "Changes not applied" ----------
  {
    const store = baseStore();
    const out = JSON.parse(carried.gcOutbox); // based on roadZoom 'year'
    store.settings = JSON.stringify({ dailyLimitMin: 200, weekendLimitMin: 120, weekStart: 1, roadZoom: '6m' }); // another device saved meanwhile
    const theirs = store.settings;
    const env = mkEnv(store, [T('a', 'Grammar')]);
    const dom = await boot(env, { gcOutbox: JSON.stringify(out) }); const w = dom.window, { q, t, txt } = kit(w);
    await wait(150);
    ok('4 the newer value from the other device is not overwritten', store.settings === theirs);
    ok('4 the screen shows the other device\'s value', t.r3.set().roadZoom === '6m' && t.r3.set().dailyLimitMin === 200);
    ok('4 the entry left the outbox', !Object.keys(t.safe.outbox()).length);
    ok('4 and is in the "Changes not applied" list', t.safe.conflicts().length === 1 && t.safe.conflicts()[0].k === 'settings' && JSON.parse(t.safe.conflicts()[0].json).roadZoom === '3m');
    ok('4 a quiet log line without content', t.safe.errLog().some(x => /not applied/.test(x.msg)) && !t.safe.errLog().some(x => /3m|Spanish/.test(x.msg)));
    await tab(w, 'settings');
    ok('4 Settings shows "Changes not applied" with Apply mine / Discard', !!q('#ob-conf') && /Changes not applied/.test(txt(q('#ob-conf'))) && !!q('#ob-conf [data-ob=apply]') && !!q('#ob-conf [data-ob=discard]'));
    ok('4 the owner can view a summary of their version', /Settings/.test(txt(q('#ob-conf .ob-c'))) && /fields/.test(txt(q('#ob-conf .ob-c'))) && /roadZoom/.test(txt(q('#ob-conf .ob-json'))));
    q('#ob-conf [data-ob=apply]').click(); await wait(200);
    ok('4 Apply mine saves the kept version on purpose', JSON.parse(store.settings).roadZoom === '3m' && !t.safe.conflicts().length);
    ok('4 the list is gone', !q('#ob-conf'));
    // Discard
    w.localStorage.setItem('gcOutboxConflicts', JSON.stringify([{ k: 'goal_p2', json: '{"why":"x"}', ts: Date.now(), at: Date.now() }]));
    await tab(w, 'today'); await tab(w, 'settings');
    ok('4 a goal entry is named after its goal', /Goal: Pass the exam/.test(txt(q('#ob-conf'))));
    const before = store.goal_p2; q('#ob-conf [data-ob=discard]').click(); await wait(60);
    ok('4 Discard drops it and changes nothing', store.goal_p2 === before && !t.safe.conflicts().length && !q('#ob-conf'));
    dom.window.close();
  }

  // ---------- 4b. our own earlier value is not a conflict (a write landed while a newer one waited) ----------
  {
    const store = baseStore(), env = mkEnv(store, [T('a', 'Grammar')]);
    const dom = await boot(env); const w = dom.window, { t } = kit(w);
    env.ctl.persist = 'throw';
    const g = JSON.parse(store.goal_p1); g.why = 'A'; const jA = JSON.stringify(g); await t.safe.persist('goal_p1', jA);
    g.why = 'B'; await t.safe.persist('goal_p1', JSON.stringify(g));
    store.goal_p1 = jA; // A did arrive after all (the app saved it but the answer was lost)
    env.ctl.persist = 'ok'; await t.safe.flush(); await wait(200);
    ok('4b B goes out over our own A (no false conflict)', JSON.parse(store.goal_p1).why === 'B' && !t.safe.conflicts().length, store.goal_p1);
    dom.window.close();
  }

  // ---------- 5. a failed read of a time-records month never writes a month holding only the new record ----------
  {
    const store = baseStore(), mk = 'focusLog_' + day(0).slice(0, 7);
    store[mk] = JSON.stringify([{ id: 'r1', start: Date.now() - 2 * H, end: Date.now() - H, durationMs: H, mode: 'Countdown', projectId: 'p1' }, { id: 'r2', start: Date.now() - 5 * H, durationMs: H / 2, mode: 'Pomodoro', projectId: 'p1' }]);
    const tasks = [T('a', 'Grammar')], env = mkEnv(store, tasks);
    const dom = await boot(env); const w = dom.window, { q } = kit(w);
    env.ctl.loadThrow[mk] = true;
    await tab(w, 'goals'); await wait(60); q('.goal-card[data-id=p2] [data-act=goal-menu]').click(); await wait(40); q('.r11g-mi[data-k=log]').click(); await wait(60);
    q('#mt-title').value = 'On the phone'; q('[data-m="30"]') && q('[data-m="30"]').click();
    if (!q('[data-m="30"]')) { q('#mt-h').value = '0'; q('#mt-m').value = '30'; }
    q('#mt-form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(250);
    const arr = JSON.parse(store[mk]);
    ok('5 the month was not wiped while it could not be read', arr.length === 2 && arr.some(r => r.id === 'r1'), store[mk]);
    ok('5 the new record waits in the outbox with the two old ones', (() => { const e = kit(w).t.safe.outbox()[mk]; const a = e && JSON.parse(e.json); return a && a.length === 3 && a.some(r => r.mode === 'manual'); })());
    delete env.ctl.loadThrow[mk]; await wait(200);
    const arr2 = JSON.parse(store[mk]);
    ok('5 once the month can be read it is saved with all three', arr2.length === 3 && arr2.some(r => r.mode === 'manual'), store[mk]);
    dom.window.close();
  }

  // ---------- 6. task writes: in-memory queue, retry, never a false success ----------
  {
    const store = baseStore(), tasks = [T('a', 'Grammar', { dueDay: day(0) }), T('b', 'Listening', { dueDay: day(0) })], env = mkEnv(store, tasks);
    const dom = await boot(env); const w = dom.window, { t } = kit(w);
    env.ctl.taskCalls = 0; env.ctl.task = 2;
    let threw = false; try { await w.PluginAPI.updateTask('a', { isDone: true }); } catch (e) { threw = true; }
    ok('6 a failed task write still fails for the caller (no false success)', threw && !tasks[0].isDone);
    ok('6 it waits in the in-memory queue', t.safe.OB.tasks.length === 1);
    ok('6 the status line says not saved yet, with Retry', /^Not saved yet — retrying…\s*Retry$/.test(line(w)), line(w));
    ok('6 task writes are not stored in localStorage', !/isDone/.test(w.localStorage.getItem('gcOutbox') || ''));
    await wait(300);
    ok('6 it is retried until it works', tasks[0].isDone === true && !t.safe.OB.tasks.length, JSON.stringify(t.safe.OB.tasks));
    ok('6 then "Saved"', line(w) === 'Saved' || line(w) === '', line(w));
    // a later successful write to the same field cancels the stale queued one
    env.ctl.taskCalls = 0; env.ctl.task = 1;
    try { await w.PluginAPI.updateTask('b', { isDone: true }); } catch (e) { /* queued */ }
    env.ctl.task = 'ok'; await w.PluginAPI.updateTask('b', { isDone: false });
    ok('6 a newer write to the same field drops the queued one', !t.safe.OB.tasks.length);
    await wait(150);
    ok('6 so the retry never flips it back', tasks[1].isDone === false);
    // an add that arrived although it timed out is not made twice
    env.ctl.task = 'arrive-then-throw';
    try { await w.PluginAPI.addTask({ title: 'New one', projectId: 'p1' }); } catch (e) { /* queued */ }
    ok('6 the timed-out add is queued', t.safe.OB.tasks.length === 1);
    await wait(250);
    ok('6 and not added a second time', tasks.filter(x => x.title === 'New one').length === 1 && !t.safe.OB.tasks.length);
    // Retry button runs it now
    env.ctl.taskCalls = 0; env.ctl.task = 1; t.safe.cfg.delays = [5000, 5000, 5000, 5000, 5000];
    try { await w.PluginAPI.updateTask('a', { timeEstimate: 2 * H }); } catch (e) { /* queued */ }
    env.ctl.task = 'ok'; w.document.querySelector('#gc-safe [data-safe=retry]').click(); await wait(80);
    ok('6 Retry sends it right away', tasks[0].timeEstimate === 2 * H && !t.safe.OB.tasks.length);
    dom.window.close();
  }

  // ---------- 7. render safety net ----------
  {
    const store = baseStore(), env = mkEnv(store, [T('a', 'Grammar', { dueDay: day(0) })]);
    const dom = await boot(env); const w = dom.window, { q, t, txt } = kit(w);
    const set = t.r3.set(); w.localStorage.removeItem('gcHostData'); set.reminders.morning = '07:05';
    { const v = w.document.getElementById('view'); Object.defineProperty(v, 'innerHTML', { configurable: true, set() { delete v.innerHTML; throw new Error('boom in render'); } }); }
    await tab(w, 'calendar');
    ok('7 a failing page shows the calm card, not a blank page', /This page hit a problem\./.test(txt(q('#view'))) && /Your data is safe\./.test(txt(q('#view'))));
    ok('7 with Reload, Go to Today and Save a problem report', !!q('[data-crash=reload]') && !!q('[data-crash=today]') && !!q('[data-crash=report]'));
    const log = t.safe.errLog(), last = log[log.length - 1];
    ok('7 the error is kept in gcErrLog (message, stack, tab, version)', last && last.msg === 'boom in render' && /boom/.test(last.stack) && last.tab === 'calendar' && last.ver);
    ok('7 the app page data is still published', /07:05/.test(w.localStorage.getItem('gcHostData') || ''));
    const rep = t.safe.reportText(last);
    ok('7 the problem report has version, page, error and stack, no titles', /Version: \d/.test(rep) && /Page: calendar/.test(rep) && /boom in render/.test(rep) && !/Grammar|Spanish/.test(rep));

    q('[data-crash=today]').click(); await wait(40);
    ok('7 Go to Today draws Today again', !/This page hit a problem/.test(txt(q('#view'))) && w.document.querySelector('.tab.active').dataset.tab === 'today');
    // gcErrLog keeps 20 at most
    w.localStorage.setItem('gcErrLog', JSON.stringify(Array.from({ length: 25 }, (x, i) => ({ msg: 'e' + i }))));
    { const v = w.document.getElementById('view'); Object.defineProperty(v, 'innerHTML', { configurable: true, set() { delete v.innerHTML; throw new Error('again'); } }); }
    await tab(w, 'calendar');
    ok('7 gcErrLog keeps the last 20', t.safe.errLog().length === 20 && t.safe.errLog()[19].msg === 'again');

    // ---------- 8. the action guard ----------
    await tab(w, 'year');
    const z = q('[data-act=road-zoom][data-z="6m"]');
    Object.defineProperty(set, 'roadZoom', { configurable: true, get() { throw new Error('boom in action'); }, set() {} });
    z.click(); await wait(40);
    ok('8 a failing button shows "Something went wrong — nothing was lost"', /^Something went wrong — nothing was lost/.test(line(w)), line(w));
    ok('8 and logs it', t.safe.errLog().some(x => x.msg === 'boom in action' && x.where === 'action'));
    dom.window.close();
  }

  // ---------- 9. startup self-check ----------
  {
    const store = baseStore(), mk = 'focusLog_' + day(0).slice(0, 7);
    store.settings = JSON.stringify({ dailyLimitMin: 120, weekStart: 'monday', daysOff: 5, lastReviewDay: 'soon', roadZoom: 'year' });
    store.goal_p1 = JSON.stringify(Object.assign(JSON.parse(store.goal_p1), { deadline: 12345, milestones: 'x', why: 'secret why' }));
    store[mk] = '{not json';
    const ls = { gcOutbox: JSON.stringify({ trash: { k: 'trash', json: 5 } }) };
    const env = mkEnv(store, [T('a', 'Grammar')]);
    const dom = await boot(env, ls); const w = dom.window, { t, txt, q } = kit(w);
    const lines = t.safe.errLog().filter(x => x.where === 'self-check');
    ok('9 one self-check line after loading', lines.length === 1, JSON.stringify(t.safe.errLog()));
    const m = lines[0] ? lines[0].msg : '';
    ok('9 it names what was repaired', /settings\.weekStart/.test(m) && /settings\.daysOff/.test(m) && /lastReviewDay date/.test(m) && /goal\(s\) with a bad deadline/.test(m) && /bad milestones/.test(m) && /broken outbox entry dropped/.test(m) && /focusLog_.*unreadable/.test(m), m);
    ok('9 no user content in it', !/secret|Spanish|Grammar|12345/.test(m));
    ok('9 the broken outbox entry is gone', w.localStorage.getItem('gcOutbox') === null);
    ok('9 no status line when saving is not blocked', line(w) === '');
    ok('9 the page still works', !!q('#view') && txt(q('#view')).length > 20);
    dom.window.close();
    const store2 = baseStore(); store2.goal_p2 = '{broken';
    const dom2 = await boot(mkEnv(store2, [T('a', 'Grammar')])); const w2 = dom2.window;
    ok('9 an unreadable goal (saving blocked) shows one line', /One goal could not be read, so it is not saved over\. Your data is safe\./.test(line(w2)), line(w2));
    ok('9 and logs it', kit(w2).t.safe.errLog().some(x => /1 goal\(s\) unreadable/.test(x.msg)));
    dom2.window.close();
  }

  console.log(fail ? fail + ' FAILED' : 'all passed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
