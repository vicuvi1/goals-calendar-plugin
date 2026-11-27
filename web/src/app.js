// Web host for the Goals & Calendar view.
// The view (../index.html) was written as a Super Productivity plugin and talks to `window.PluginAPI`.
// This file provides that same API on top of Supabase, plus what the desktop app used to supply:
// sign-in, storage and sync, a timer, repeating tasks and notifications.
(function () {
  'use strict';
  const CFG = window.GC_CONFIG;
  const sb = window.supabase.createClient(CFG.url, CFG.key);
  const TABLE = 'goals_items';
  const KINDS = ['task', 'project', 'kv', 'repeat'];
  const WD = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const INBOX = { id: 'INBOX_PROJECT', title: 'Inbox', theme: {} };
  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const dayOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => dayOf(new Date());
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  const clone = o => JSON.parse(JSON.stringify(o));
  // Postgres returns JSON keys in its own order, so compare with sorted keys.
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  function ls(key, val) {
    try {
      if (val === undefined) return localStorage.getItem(key);
      if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, val);
    } catch (e) { /* private mode or full: the app still works, it just cannot keep an offline copy */ }
    return null;
  }

  // ---------- state ----------
  let user = null;
  let rows = { task: {}, project: {}, kv: {}, repeat: {} }; // kind -> id -> data
  let trash = {};   // "kind|id" -> data, so a delete can be undone
  let outbox = {};  // "kind|id" -> { kind, id, data, deleted, n }: changes not yet confirmed by the server
  let cursor = null; // newest server timestamp already applied
  let seq = 0;
  const hooks = {};
  const fire = name => (hooks[name] || []).forEach(fn => { try { fn(); } catch (e) { console.warn(e); } });

  // ---------- local copy (fast start, and work continues without a connection) ----------
  const cacheKey = () => 'gcw:data:' + user.id;
  let cacheTimer = null;
  function saveCacheNow() { clearTimeout(cacheTimer); cacheTimer = null; if (user) ls(cacheKey(), JSON.stringify({ rows, outbox, cursor })); }
  function saveCache() { if (!cacheTimer) cacheTimer = setTimeout(saveCacheNow, 250); }
  function loadCache() {
    try {
      const c = JSON.parse(ls(cacheKey()) || 'null');
      if (!c || !c.rows) return false;
      KINDS.forEach(k => { rows[k] = c.rows[k] || {}; });
      outbox = c.outbox || {}; cursor = c.cursor || null;
      Object.keys(outbox).forEach(k => { seq = Math.max(seq, outbox[k].n || 0); });
      return true;
    } catch (e) { return false; }
  }

  // ---------- sync ----------
  let status = 'saved';
  function setStatus(s) {
    status = s;
    const el = $('sync'); if (!el) return;
    const text = { saved: 'Saved', saving: 'Saving…', offline: 'Offline', error: 'Not saved yet' }[s];
    const tip = { saved: 'Everything is saved to your account.', saving: 'Saving your changes…', offline: 'No connection. Changes are kept on this device and sent when you are back online.', error: 'Could not reach the server. Changes are kept on this device and will be sent again shortly.' }[s];
    el.dataset.s = s; el.title = tip; el.querySelector('span').textContent = text;
  }
  function put(kind, id, data, deleted) {
    const key = kind + '|' + id;
    if (deleted) { if (rows[kind][id]) trash[key] = rows[kind][id]; delete rows[kind][id]; }
    else { rows[kind][id] = data; delete trash[key]; }
    outbox[key] = { kind, id, data: deleted ? (trash[key] || data || {}) : data, deleted: !!deleted, n: ++seq };
    saveCache(); scheduleFlush();
  }
  let flushTimer = null, flushing = false;
  function scheduleFlush(ms) { clearTimeout(flushTimer); flushTimer = setTimeout(flush, ms == null ? 400 : ms); setStatus(navigator.onLine === false ? 'offline' : 'saving'); }
  async function flush() {
    clearTimeout(flushTimer);
    if (flushing) { flushTimer = setTimeout(flush, 300); return; }
    const batch = Object.keys(outbox).map(k => outbox[k]);
    if (!batch.length) { setStatus(navigator.onLine === false ? 'offline' : 'saved'); return true; }
    if (navigator.onLine === false) { setStatus('offline'); return false; }
    flushing = true;
    try {
      for (let i = 0; i < batch.length; i += 200) {
        const part = batch.slice(i, i + 200);
        const { error } = await sb.from(TABLE).upsert(part.map(r => ({ user_id: user.id, kind: r.kind, id: r.id, data: r.data, deleted: r.deleted })), { onConflict: 'user_id,kind,id' });
        if (error) throw error;
        part.forEach(r => { const k = r.kind + '|' + r.id; if (outbox[k] && outbox[k].n === r.n) delete outbox[k]; });
      }
      saveCache(); flushing = false;
      if (Object.keys(outbox).length) { scheduleFlush(50); return true; }
      setStatus('saved'); return true;
    } catch (e) {
      flushing = false; console.warn('goals: save failed', e);
      setStatus(navigator.onLine === false ? 'offline' : 'error');
      flushTimer = setTimeout(flush, 10000);
      return false;
    }
  }
  let pulling = null;
  function pull() { if (!pulling) pulling = doPull().finally(() => { pulling = null; }); return pulling; }
  async function doPull() {
    const first = !cursor;
    // Re-read a few seconds before the cursor: rows saved at almost the same moment can arrive out of order.
    const since = first ? null : new Date(new Date(cursor).getTime() - 5000).toISOString();
    const changed = {}; let newest = cursor, from = 0;
    for (;;) {
      let q = sb.from(TABLE).select('kind,id,data,deleted,updated_at').order('updated_at', { ascending: true }).order('id', { ascending: true }).range(from, from + 999);
      q = first ? q.eq('deleted', false) : q.gt('updated_at', since);
      const { data, error } = await q;
      if (error) throw error;
      data.forEach(r => {
        if (!newest || r.updated_at > newest) newest = r.updated_at;
        if (!rows[r.kind] || outbox[r.kind + '|' + r.id]) return; // a newer local change is still waiting to be sent
        const cur = rows[r.kind][r.id];
        if (r.deleted) { if (cur) { delete rows[r.kind][r.id]; changed[r.kind] = 1; } }
        else if (!cur || canon(cur) !== canon(r.data)) { rows[r.kind][r.id] = r.data; changed[r.kind] = 1; }
      });
      if (data.length < 1000) break;
      from += 1000;
    }
    cursor = newest; saveCache();
    return changed;
  }
  let pullTimer = null;
  function schedulePull(ms) { clearTimeout(pullTimer); pullTimer = setTimeout(refreshFromServer, ms == null ? 600 : ms); }
  async function refreshFromServer() {
    if (!user || navigator.onLine === false) return;
    try {
      await flush();
      const ch = await pull();
      if (ch.repeat || ch.task) genRepeats();
      if (ch.task) { fire('anyTaskUpdate'); renderTimer(); }
      if (ch.project) fire('projectListUpdate');
      if (ch.kv) fire('persistedDataChanged');
      if (status === 'error' || status === 'offline') setStatus(Object.keys(outbox).length ? 'saving' : 'saved');
    } catch (e) { console.warn('goals: refresh failed', e); }
  }

  // ---------- repeating tasks ----------
  // A repeat is a weekly pattern. Its task for a day is created on that day, with an id that is the same
  // on every device, so two devices opening the app at once cannot create it twice.
  function genRepeats() {
    const d = today(), dow = new Date().getDay(); let made = false;
    Object.keys(rows.repeat).forEach(id => {
      const c = rows.repeat[id];
      if (c.lastDay && c.lastDay >= d) return;
      if ((c.startDate && d < c.startDate) || (c.repeatUntilDay && d > c.repeatUntilDay) || !c[WD[dow]]) return;
      const tid = 'rp_' + id + '_' + d;
      if (!rows.task[tid] && !trash['task|' + tid]) {
        put('task', tid, { id: tid, title: c.title, projectId: c.projectId || null, timeEstimate: c.timeEstimate || 0, timeSpent: 0, timeSpentOnDay: {}, isDone: false, dueDay: d, subTaskIds: [], tagIds: [], created: Date.now(), repeatCfgId: id });
        made = true;
      }
      put('repeat', id, Object.assign({}, c, { lastDay: d }));
    });
    return made;
  }

  // ---------- timer ----------
  const timerKey = () => 'gcw:timer:' + user.id;
  let timer = null; // { taskId, last, pending } : `pending` is time counted but not yet written to the task
  const GAP = 5 * 60000; // a longer silence means the device slept or the app was closed: do not count it
  function timerLoad() {
    try { timer = JSON.parse(ls(timerKey()) || 'null'); } catch (e) { timer = null; }
    if (timer && !rows.task[timer.taskId]) timer = null;
    if (timer && Date.now() - timer.last > GAP) { commitTimer(); timer = null; ls(timerKey(), null); }
  }
  function commitTimer() {
    if (!timer || !timer.pending) return;
    const t = rows.task[timer.taskId];
    if (t) {
      const d = today(), by = Object.assign({}, t.timeSpentOnDay);
      by[d] = (by[d] || 0) + timer.pending;
      put('task', t.id, Object.assign({}, t, { timeSpentOnDay: by, timeSpent: (t.timeSpent || 0) + timer.pending }));
      fire('anyTaskUpdate');
    }
    timer.pending = 0;
  }
  function timerTick() {
    if (!timer) return;
    const now = Date.now(), gap = now - timer.last;
    if (gap > 0 && gap <= GAP) timer.pending = (timer.pending || 0) + gap;
    timer.last = now;
    if (!rows.task[timer.taskId]) { timer = null; ls(timerKey(), null); renderTimer(); return; }
    if (timer.pending >= 30000) commitTimer();
    ls(timerKey(), JSON.stringify(timer));
    renderTimer();
  }
  function stopTimer(markDone) {
    if (!timer) return;
    timerTick(); commitTimer();
    const id = timer.taskId; timer = null; ls(timerKey(), null);
    if (markDone && rows.task[id]) { put('task', id, Object.assign({}, rows.task[id], { isDone: true, doneOn: Date.now() })); fire('anyTaskUpdate'); }
    renderTimer();
  }
  function fmtClock(ms) { const s = Math.floor(ms / 1000), hh = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60); return (hh ? hh + ':' + pad(mm) : mm) + ':' + pad(s % 60); }
  function renderTimer() {
    const el = $('timer'); if (!el) return;
    const t = timer && rows.task[timer.taskId];
    el.hidden = !t;
    if (!t) { document.title = 'Goals & Calendar'; return; }
    const total = ((t.timeSpentOnDay || {})[today()] || 0) + (timer.pending || 0);
    $('timer-title').textContent = t.title;
    $('timer-time').textContent = fmtClock(total);
    document.title = fmtClock(total) + ' · ' + t.title;
  }

  // ---------- notifications ----------
  let bannerTimer = null;
  function banner(text) {
    const el = $('banner'); if (!el) return;
    el.textContent = text; el.hidden = false;
    clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { el.hidden = true; }, 12000);
  }
  async function notify(o) {
    const title = (o && o.title) || 'Goals & Calendar', body = (o && o.body) || '';
    if (!('Notification' in window)) { banner(title + ' ' + body); return; }
    let perm = Notification.permission;
    if (perm === 'default') { try { perm = await Notification.requestPermission(); } catch (e) { /* needs a click on some browsers */ } }
    if (perm !== 'granted') { banner(title + ' ' + body); return; }
    const opts = { body, icon: 'icons/icon-192.png', tag: 'goals-' + title };
    try {
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) await reg.showNotification(title, opts); else new Notification(title, opts);
    } catch (e) { banner(title + ' ' + body); }
  }

  // ---------- the API the view expects ----------
  function goalKey(pid) { return 'goal_' + String(pid).replace(/[^A-Za-z0-9_-]/g, '_'); }
  function needTask(id) { const t = rows.task[id]; if (!t) throw new Error('This task no longer exists.'); return t; }
  const PluginAPI = {
    isWeb: true,
    Hooks: {},
    registerHook: (name, fn) => { (hooks[name] = hooks[name] || []).push(fn); return Promise.resolve(); },
    registerHeaderButton: () => {}, registerMenuEntry: () => {}, showIndexHtmlAsView: () => {},
    getDayContext: async () => ({ todayStr: today(), startOfNextDayDiffMs: 0 }),
    getTasks: async () => Object.keys(rows.task).map(id => clone(rows.task[id])),
    getArchivedTasks: async () => [],
    getAllProjects: async () => [clone(INBOX)].concat(Object.keys(rows.project).map(id => clone(rows.project[id])).sort((a, b) => (a.created || 0) - (b.created || 0))),
    loadSyncedData: async key => { const r = rows.kv[key]; return r && typeof r.v === 'string' ? r.v : null; },
    persistDataSynced: async (str, key) => { put('kv', key, { v: String(str) }); },
    addTask: async o => {
      const id = newId();
      put('task', id, { id, title: String(o.title || '').trim() || 'Untitled', projectId: o.projectId || null, timeEstimate: Math.max(0, +o.timeEstimate || 0), timeSpent: 0, timeSpentOnDay: {}, isDone: false, dueDay: o.dueDay || null, subTaskIds: [], tagIds: [], created: Date.now() });
      return id;
    },
    updateTask: async (id, u) => {
      const t = Object.assign({}, needTask(id), u);
      if ('isDone' in u) t.doneOn = u.isDone ? Date.now() : null;
      put('task', id, t);
      if (u.isDone && timer && timer.taskId === id) stopTimer(false);
      renderTimer();
    },
    deleteTask: async id => {
      const t = needTask(id);
      if (timer && timer.taskId === id) stopTimer(false);
      (t.subTaskIds || []).forEach(s => { if (rows.task[s]) put('task', s, null, true); });
      put('task', id, null, true);
    },
    restoreTask: async id => { const t = trash['task|' + id]; if (!t) throw new Error('It can no longer be brought back.'); put('task', id, t); (t.subTaskIds || []).forEach(s => { const x = trash['task|' + s]; if (x) put('task', s, x); }); },
    addProject: async o => {
      const id = newId();
      put('project', id, { id, title: String(o.title || '').trim() || 'Untitled goal', theme: Object.assign({ primary: '#607d8b' }, o.theme || {}), created: Date.now() });
      return id;
    },
    updateProject: async (id, u) => { const p = rows.project[id]; if (!p) throw new Error('This goal no longer exists.'); put('project', id, Object.assign({}, p, u)); },
    deleteProject: async id => {
      if (!rows.project[id]) throw new Error('This goal no longer exists.');
      Object.keys(rows.task).forEach(tid => { if (rows.task[tid].projectId === id) { if (timer && timer.taskId === tid) stopTimer(false); put('task', tid, null, true); } });
      Object.keys(rows.repeat).forEach(rid => { if (rows.repeat[rid].projectId === id) put('repeat', rid, null, true); });
      if (rows.kv[goalKey(id)]) put('kv', goalKey(id), null, true);
      put('project', id, null, true);
    },
    addTaskRepeatCfg: async (taskId, cfg) => {
      const t = needTask(taskId), id = newId();
      put('repeat', id, Object.assign({}, cfg, { id, title: t.title, projectId: t.projectId || null, timeEstimate: t.timeEstimate || 0, lastDay: t.dueDay || today() }));
      put('task', taskId, Object.assign({}, t, { repeatCfgId: id }));
      return id;
    },
    deleteTaskRepeatCfg: async id => {
      if (rows.repeat[id]) put('repeat', id, null, true);
      Object.keys(rows.task).forEach(tid => { const t = rows.task[tid]; if (t.repeatCfgId === id) { const c = Object.assign({}, t); delete c.repeatCfgId; put('task', tid, c); } });
    },
    startTracking: async id => {
      needTask(id);
      if (timer && timer.taskId !== id) stopTimer(false);
      if (!timer) timer = { taskId: id, last: Date.now(), pending: 0 };
      ls(timerKey(), JSON.stringify(timer)); renderTimer();
    },
    notify: notify,
    showSnack: o => { if (!('Notification' in window) || Notification.permission !== 'granted') banner((o && o.msg) || ''); },
  };

  // ---------- theme ----------
  function applyTheme() {
    const pref = ls('gcw:theme') || 'auto';
    const dark = pref === 'dark' || (pref === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const r = document.documentElement;
    r.classList.toggle('dark', dark); r.dataset.dark = dark ? '1' : '0';
    const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = dark ? '#12141b' : '#f4f5fa';
    const b = $('theme-btn'); if (b) b.textContent = 'Look: ' + { auto: 'same as device', light: 'light', dark: 'dark' }[pref];
  }
  applyTheme();
  if (window.matchMedia) { const mq = window.matchMedia('(prefers-color-scheme: dark)'); if (mq.addEventListener) mq.addEventListener('change', applyTheme); }

  // ---------- sign-in screen ----------
  let authMode = 'in';
  function showAuth(msg, isError) {
    $('boot').hidden = true; $('shell').hidden = true; $('auth').hidden = false;
    const up = authMode === 'up', forgot = authMode === 'forgot', fresh = authMode === 'new';
    $('auth-title').textContent = fresh ? 'Choose a new password' : forgot ? 'Reset your password' : up ? 'Create your account' : 'Sign in';
    $('auth-sub').textContent = fresh ? 'Type the new password you want to use.' : forgot ? 'We will email you a link to choose a new password.' : up ? 'One account, so your goals follow you to every device.' : 'Your goals, tasks and calendar on every device.';
    $('auth-email-row').hidden = fresh; $('auth-pass-row').hidden = forgot;
    $('auth-pass').autocomplete = up || fresh ? 'new-password' : 'current-password';
    $('auth-go').textContent = fresh ? 'Save password' : forgot ? 'Send the link' : up ? 'Create account' : 'Sign in';
    $('auth-switch').textContent = up ? 'I already have an account' : 'Create an account';
    $('auth-switch').hidden = forgot || fresh; $('auth-forgot').hidden = authMode !== 'in'; $('auth-back').hidden = !forgot;
    const m = $('auth-msg'); m.textContent = msg || ''; m.hidden = !msg; m.className = 'auth-msg' + (isError ? ' err' : '');
  }
  function plain(e) {
    const m = String((e && e.message) || e || '');
    if (/invalid login credentials/i.test(m)) return 'That email and password do not match. Check them and try again.';
    if (/email not confirmed/i.test(m)) return 'Open the confirmation email we sent you and press the link, then sign in here.';
    if (/already registered/i.test(m)) return 'There is already an account with this email. Sign in instead.';
    if (/at least \d+ characters/i.test(m)) return 'The password is too short. Use at least 6 characters.';
    if (/rate limit|only request this after/i.test(m)) return 'Too many tries. Wait a minute and try again.';
    if (/failed to fetch|network/i.test(m)) return 'No connection to the server. Check your internet and try again.';
    return m || 'Something went wrong. Try again.';
  }
  $('auth-form').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('auth-email').value.trim(), pass = $('auth-pass').value, btn = $('auth-go');
    btn.disabled = true;
    try {
      if (authMode === 'new') {
        const { error } = await sb.auth.updateUser({ password: pass }); if (error) throw error;
        location.replace(location.pathname);
      } else if (authMode === 'forgot') {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }); if (error) throw error;
        authMode = 'in'; showAuth('Check your email for the link to choose a new password.');
      } else if (authMode === 'up') {
        const { data, error } = await sb.auth.signUp({ email, password: pass, options: { emailRedirectTo: location.origin + location.pathname } }); if (error) throw error;
        if (data.user && data.user.identities && !data.user.identities.length) throw new Error('already registered');
        if (!data.session) { authMode = 'in'; showAuth('Almost there. Open the email we just sent to ' + email + ' and press the link to confirm. Then sign in here.'); }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password: pass }); if (error) throw error;
      }
    } catch (err) { showAuth(plain(err), true); }
    btn.disabled = false;
  });
  $('auth-switch').onclick = () => { authMode = authMode === 'up' ? 'in' : 'up'; showAuth(); };
  $('auth-forgot').onclick = () => { authMode = 'forgot'; showAuth(); };
  $('auth-back').onclick = () => { authMode = 'in'; showAuth(); };

  // ---------- top bar ----------
  $('timer-stop').onclick = () => stopTimer(false);
  $('timer-done').onclick = () => stopTimer(true);
  $('sync').onclick = () => { schedulePull(0); };
  const menu = $('menu');
  $('account').onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; };
  document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true; });
  $('theme-btn').onclick = () => { const order = ['auto', 'light', 'dark'], cur = ls('gcw:theme') || 'auto'; ls('gcw:theme', order[(order.indexOf(cur) + 1) % 3]); applyTheme(); };
  $('backup-btn').onclick = () => {
    const blob = new Blob([JSON.stringify({ app: 'goals-calendar-web', exported: new Date().toISOString(), rows }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'goals-backup-' + today() + '.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000); menu.hidden = true;
  };
  $('signout-btn').onclick = async () => {
    if (Object.keys(outbox).length && !(await flush())) {
      if (!confirm('Some changes are not saved to your account yet (no connection). If you sign out now they stay on this device only until you sign in here again. Sign out anyway?')) return;
    }
    stopTimer(false); saveCacheNow();
    await sb.auth.signOut();
  };

  // ---------- start ----------
  let started = false;
  function loadScript(src) { return new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => bad(new Error('Could not load ' + src)); document.body.appendChild(s); }); }
  function bootMsg(text, retry) { $('auth').hidden = true; $('shell').hidden = true; $('boot').hidden = false; $('boot-text').textContent = text; $('boot-retry').hidden = !retry; }
  async function startApp(u) {
    if (started) return; started = true; user = u;
    $('menu-email').textContent = user.email || '';
    const hadCache = loadCache();
    if (!hadCache) {
      bootMsg('Loading your goals…');
      // Without a local copy the first load must succeed. Starting empty could overwrite real data later.
      try { await pull(); } catch (e) { started = false; bootMsg('Could not load your data. ' + plain(e), true); return; }
    }
    timerLoad(); genRepeats();
    window.PluginAPI = PluginAPI;
    $('boot').hidden = true; $('auth').hidden = true; $('shell').hidden = false;
    setStatus(Object.keys(outbox).length ? 'saving' : 'saved'); renderTimer();
    try { await loadScript('plugin-view.js'); await loadScript('reminders.js'); }
    catch (e) { bootMsg('Could not load the app. Check your connection and try again.', true); started = false; return; }
    if (hadCache) schedulePull(0); else if (Object.keys(outbox).length) scheduleFlush(0);

    sb.channel('goals-items').on('postgres_changes', { event: '*', schema: 'public', table: TABLE, filter: 'user_id=eq.' + user.id }, () => schedulePull()).subscribe();
    window.addEventListener('focus', () => schedulePull(200));
    window.addEventListener('online', () => { setStatus('saving'); schedulePull(0); });
    window.addEventListener('offline', () => setStatus('offline'));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedulePull(200); else { timerTick(); commitTimer(); saveCacheNow(); flush(); } });
    window.addEventListener('pagehide', () => { timerTick(); commitTimer(); saveCacheNow(); });
    setInterval(timerTick, 1000);
    setInterval(() => schedulePull(0), 120000);
    let lastDay = today();
    setInterval(() => { const d = today(); if (d !== lastDay) { lastDay = d; if (timer) { timerTick(); commitTimer(); } genRepeats(); fire('dayChange'); } }, 30000);
  }
  $('boot-retry').onclick = () => location.reload();

  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') { authMode = 'new'; showAuth(); return; }
    if (event === 'SIGNED_OUT') { if (started) location.reload(); else showAuth(); return; }
    if (session && session.user && authMode !== 'new') setTimeout(() => startApp(session.user), 0);
  });
  sb.auth.getSession().then(({ data }) => { if (!data.session && !started && authMode !== 'new') showAuth(); }).catch(() => showAuth());

  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
  window.__gcWeb = { flush, pull: refreshFromServer, state: () => ({ status, outbox: Object.keys(outbox).length, tasks: Object.keys(rows.task).length, timer }) };
})();
