  // ---------- loading ----------
  function goalKey(pid) { return 'goal_' + String(pid).replace(/[^A-Za-z0-9_-]/g, '_'); }
  function extractRepeatCfgs(st) {
    const raw = st && st.taskRepeatCfgs;
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.filter(Boolean);
    if (raw.entities && typeof raw.entities === 'object') return Object.keys(raw.entities).map(k => raw.entities[k]).filter(Boolean);
    if (typeof raw === 'object') return Object.keys(raw).map(k => raw[k]).filter(x => x && typeof x === 'object' && x.id);
    return [];
  }
  async function loadActive() {
    if (API.getDayContext) {
      try { const dc = await API.getDayContext(); if (dc && dc.todayStr) { S.today = dc.todayStr; S.dayDiff = dc.startOfNextDayDiffMs || 0; } } catch (e) { S.today = localDay(new Date()); }
    } else S.today = localDay(new Date());
    const r = await Promise.all([API.getTasks(), API.getAllProjects()]);
    S.tasks = r[0] || []; S.projects = r[1] || [];
    if (typeof API.getAppState === 'function') {
      try { S.repeatCfgs = extractRepeatCfgs(await API.getAppState()); } catch (e) { S.repeatCfgs = []; }
    } else S.repeatCfgs = [];
  }
  async function loadArchive() {
    try { S.archived = (API.getArchivedTasks ? await API.getArchivedTasks() : []) || []; S.archOk = true; }
    catch (e) { S.archOk = false; console.warn('goals-calendar: archive not loaded', e); }
    S.archAt = Date.now();
  }
  function normalizeSettings(raw) {
    const set = Object.assign({}, DEF_SET, (raw && typeof raw === 'object') ? raw : {});
    if (!set.reviewNotes || typeof set.reviewNotes !== 'object') set.reviewNotes = {};
    if (!set.nonGoalIds || typeof set.nonGoalIds !== 'object') set.nonGoalIds = {};
    if (!set.dayLimitOverride || typeof set.dayLimitOverride !== 'object') set.dayLimitOverride = null;
    if (['auto', 'week', 'month'].indexOf(set.calDefaultMode) < 0) set.calDefaultMode = 'auto';
    set.goalsCompact = !!set.goalsCompact;
    set.defaultEstMin = isFinite(+set.defaultEstMin) && +set.defaultEstMin >= 5 ? Math.round(+set.defaultEstMin) : 30;
    set.useRealEst = !!set.useRealEst;
    if (['morning', 'afternoon', 'evening'].indexOf(set.peakFocus) < 0) set.peakFocus = 'morning';
    set.streakShieldsPerMonth = isFinite(+set.streakShieldsPerMonth) && +set.streakShieldsPerMonth >= 0 ? Math.min(10, Math.round(+set.streakShieldsPerMonth)) : 2;
    if (!set.shieldDays || typeof set.shieldDays !== 'object') set.shieldDays = {};
    if (typeof set.lastCheckInDay !== 'string') set.lastCheckInDay = '';
    if (!set.postponeCounts || typeof set.postponeCounts !== 'object') set.postponeCounts = {};
    if (['auto', 'light', 'dark'].indexOf(set.themeMode) < 0) set.themeMode = 'auto';
    set.accent = (typeof set.accent === 'string' && /^#[0-9a-f]{3,6}$/i.test(set.accent)) ? set.accent : '';
    if (!Array.isArray(set.habits)) set.habits = [];
    if (!set.habitLog || typeof set.habitLog !== 'object') set.habitLog = {};
    set.reminders = Object.assign({ on: true, morning: '09:00', evening: '20:00' }, set.reminders || {});
    set.todayView = Object.assign({ sort: 'priority', compact: false, hide: {} }, set.todayView || {});
    if (!set.todayView.hide || typeof set.todayView.hide !== 'object') set.todayView.hide = {};
    return set;
  }
  async function loadData() {
    // Any failure here must NOT fall through to defaults, or the next save would wipe real data.
    S.dataOk = false;
    const rawSet = await API.loadSyncedData('settings');
    const set = normalizeSettings(rawSet ? JSON.parse(rawSet) : null);
    const goals = {}, broken = {};
    await Promise.all(S.projects.map(async p => {
      const r = await API.loadSyncedData(goalKey(p.id));
      if (!r) return;
      try { goals[p.id] = normGoal(JSON.parse(r)); } catch (e) { broken[p.id] = true; }
    }));
    let migrate = null;
    if (!rawSet && !Object.keys(goals).length) {
      const old = await API.loadSyncedData(LEGACY_KEY);
      if (old) { try { migrate = JSON.parse(old); } catch (e) { migrate = null; } }
    }
    S.set = set; S.goals = goals; S.broken = broken; S.dataOk = true;
    if (migrate) {
      if (migrate.settings && migrate.settings.dailyLimitMin) { S.set.dailyLimitMin = S.set.weekendLimitMin = migrate.settings.dailyLimitMin; }
      Object.keys(migrate.goals || {}).forEach(pid => {
        const o = migrate.goals[pid], g = normGoal({ deadline: o.deadline, why: o.why, milestones: o.milestones });
        Object.keys(migrate.taskMilestone || {}).forEach(tid => { if (g.milestones.some(m => m.id === migrate.taskMilestone[tid])) g.taskMs[tid] = migrate.taskMilestone[tid]; });
        S.goals[pid] = g;
      });
      await saveSettings();
      for (const pid of Object.keys(S.goals)) await saveGoal(pid);
    }
  }
  async function saveSettings(opts) {
    if (!S.dataOk) { toast('Not saved: your data did not load. Reload the view first.'); return false; }
    try {
      await API.persistDataSynced(JSON.stringify(S.set), 'settings');
      if (!(opts && opts.skipAutoSync) && typeof scheduleAutoSync === 'function') scheduleAutoSync();
      return true;
    } catch (e) { toast('Could not save: ' + errMsg(e)); return false; }
  }
  async function saveGoal(pid, opts) {
    if (!S.dataOk || S.broken[pid]) { toast('Not saved: this goal\'s data did not load correctly. Reload the view first.'); return false; }
    const g = goal(pid);
    if (S.archOk) {
      Object.keys(g.taskMs).forEach(id => { if (!S.idx[id] || !g.milestones.some(m => m.id === g.taskMs[id])) delete g.taskMs[id]; });
      Object.keys(g.deps || {}).forEach(id => { const b = g.deps[id]; if (!S.idx[id] || !b || !S.idx[b] || b === id) delete g.deps[id]; });
      Object.keys(g.taskEnergy || {}).forEach(id => { if (!S.idx[id] || ['high', 'med', 'low'].indexOf(g.taskEnergy[id]) < 0) delete g.taskEnergy[id]; });
      Object.keys(g.taskSkill || {}).forEach(id => { if (!S.idx[id] || !g.taskSkill[id]) delete g.taskSkill[id]; });
    }
    try {
      await API.persistDataSynced(JSON.stringify(g), goalKey(pid));
      if (!(opts && opts.skipAutoSync) && typeof scheduleAutoSync === 'function') scheduleAutoSync();
      return true;
    } catch (e) { toast('Could not save: ' + errMsg(e)); return false; }
  }
  function signature() {
    return JSON.stringify([S.today, S.archived.length, S.repeatCfgs.length,
      S.projects.map(p => [p.id, p.title, p.theme && p.theme.primary, !!p.isArchived, !!p.isHiddenFromMenu]),
      S.tasks.map(t => [t.id, t.title, t.isDone, t.dueDay, t.dueWithTime, t.timeEstimate, Math.floor((t.timeSpent || 0) / 60000), t.projectId, t.parentId, (t.subTaskIds || []).length, t.repeatCfgId])]);
  }
  async function reloadTasks(withArchive) {
    const before = S.tasks.length;
    await loadActive();
    if (withArchive || S.tasks.length < before || !S.archOk || Date.now() - S.archAt > 600000) await loadArchive();
    buildIndex();
  }

  // live refresh: hooks fire about once a second while tracking, so only redraw when something we show changed
  let refreshTimer = null, dataPending = false, fullPending = false, dragId = null;
  function busy() {
    if (modalRoot.innerHTML || dragId) return true;
    const a = document.activeElement;
    return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && view.contains(a));
  }
  function scheduleRefresh(opts) {
    if (opts && opts.data) dataPending = true;
    if (opts && opts.full) fullPending = true;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(async function run() {
      if (S.loading || S.error) return;
      if (busy()) { refreshTimer = setTimeout(run, 1500); return; }
      const doFull = fullPending;
      fullPending = false;
      try {
        await reloadTasks(doFull);
        let changed = false;
        if (dataPending) { dataPending = false; await loadData(); changed = true; }
        const sg = signature();
        if (sg !== S.sig) { S.sig = sg; changed = true; }
        if (changed && !busy()) render();
      } catch (e) { console.warn('goals-calendar: refresh failed', e); }
    }, 500);
  }
  async function hardReload(withData) {
    await reloadTasks(true);
    if (withData) { await loadData(); buildIndex(); }
    S.sig = signature(); render();
  }
  window.__gcTest = {
    reload: withData => hardReload(withData),
    status: pid => status(pid),
    streak: () => streak(),
    skillBreakdown: pid => skillBreakdown(pid),
    dueFollowUps: () => dueFollowUps(),
    rescueSplit: avail => rescueSplit(avail),
    simulateWhatIf: (pid, pw, off) => simulateWhatIf(pid, pw, off),
    parseCommandInput: raw => parseCommandInput(raw),
    monthlyReportData: ym => monthlyReportData(ym),
    weeklyAiBrief: () => weeklyAiBrief(),
    parseAiAdjustments: raw => parseAiAdjustments(raw),
    parseBreakdownSteps: raw => parseBreakdownSteps(raw),
    buildIcsExport: opts => buildIcsExport(opts),
    encodePairCode: (t, g) => encodePairCode(t, g),
    decodePairCode: raw => decodePairCode(raw),
    pushCloudSync: () => pushCloudSync(),
    pullCloudSync: opts => pullCloudSync(opts),
    habitStreak: hid => habitStreak(hid),
    toggleHabit: (hid, d) => toggleHabit(hid, d),
    focusAudioMode: () => FocusAudio.mode,
    addGoalNote: (pid, txt, tt) => addGoalNote(pid, txt, tt),
    safeUrl: u => safeUrl(u),
    addGoalResource: (pid, t, u) => addGoalResource(pid, t, u),
    applyBlueprint: (k, o) => applyBlueprint(k, o),
    lifeBalanceData: wr => lifeBalanceData(wr),
    repeatMinutesOn: d => repeatMinutesOn(d),
    todayImpactPreview: () => todayImpactPreview(),
    effectiveEstFactor: pid => effectiveEstFactor(pid),
    createsDepCycle: (pid, tid, bid) => createsDepCycle(goal(pid), tid, bid),
    scheduleRefresh: opts => scheduleRefresh(opts),
    recoverOptions: pid => recoverOptions(pid).options.map(o => ({ k: o.k, value: o.value, text: o.text.replace(/<[^>]+>/g, '') })),
  };
