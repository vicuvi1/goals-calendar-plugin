  // ---------- events ----------
  const acts = {
    retry: () => boot(true),
    back: () => { S.openGoalId = null; render(); },
    'open-goal': el => { S.tab = 'goals'; S.openGoalId = el.dataset.id; render(); try { window.scrollTo(0, 0); } catch (e) { /* ignore */ } },
    'new-goal': () => newGoalDialog(),
    'ai-goal': () => aiDialog(),
    'go-tab': el => { S.tab = el.dataset.t; S.openGoalId = null; render(); try { window.scrollTo(0, 0); } catch (e) { /* ignore */ } },
    tpl: el => newGoalDialog(TEMPLATES[el.dataset.t]),
    'cat-filter': el => { S.catFilter = el.dataset.c || ''; render(); },
    'go-review': () => { S.tab = 'review'; S.reviewAnchor = S.today; render(); },
    log: el => logCount(el.dataset.id, +el.dataset.n),
    'plan-goal': el => planGoal(el.dataset.id),
    'plan-all': () => planAllGoals(),
    'job-add': el => jobAddDialog(el.dataset.id),
    'job-fu': async el => {
      const pid = el.dataset.pid, g = goal(pid), it = (g.jobItems || []).find(x => x.id === el.dataset.id); if (!it) return;
      it.followUpOn = addDays(S.today, 7);
      if (await saveGoal(pid)) { render(); toast('Marked followed up — next reminder in 7 days.'); }
    },
    'job-reply': async el => {
      const pid = el.dataset.pid, g = goal(pid), it = (g.jobItems || []).find(x => x.id === el.dataset.id); if (!it) return;
      it.stage = 'reply';
      if (await saveGoal(pid)) { render(); toast('Moved "' + it.company + '" to Reply!'); }
    },
    'job-del': async el => {
      const pid = el.dataset.pid, g = goal(pid);
      g.jobItems = (g.jobItems || []).filter(x => x.id !== el.dataset.id);
      if (await saveGoal(pid)) { render(); toast('Application removed.'); }
    },
    'exam-score': el => examScoreDialog(el.dataset.id),
    'exam-del': async el => {
      const pid = el.dataset.pid, g = goal(pid);
      g.examScores = (g.examScores || []).filter(x => x.id !== el.dataset.id);
      if (await saveGoal(pid)) { render(); toast('Score removed.'); }
    },
    'spaced-rev': el => spacedRevDialog(el.dataset.id),
    'use-shield': () => shieldDialog(),
    focus: el => focusTask(el.dataset.id),
    'morning-checkin': () => morningCheckInDialog(),
    'rescue-day': () => rescueDayDialog(),
    unstick: el => procrastinationDialog(el.dataset.id),
    'what-if': el => whatIfDialog(el.dataset.id),
    'month-report': () => monthlyReportDialog(),
    'ai-review': () => weeklyAiDialog(),
    'ai-chat': () => aiChatDialog(),
    breakdown: el => breakdownTaskDialog(el.dataset.id),
    'ics-export': () => icsExportDialog(),
    'cloud-sync': () => cloudSyncDialog(),
    'install-pwa': () => installPwa(),
    'habit-toggle': el => toggleHabit(el.dataset.id),
    'habits-manage': () => habitsDialog(),
    'note-del': async el => {
      const pid = el.dataset.pid, g = goal(pid);
      g.notes = (g.notes || []).filter(x => x.id !== el.dataset.id);
      if (await saveGoal(pid)) { render(); toast('Study note removed.'); }
    },
    blueprints: () => blueprintsDialog(),
    'res-del': async el => {
      const pid = el.dataset.pid, g = goal(pid);
      g.resources = (g.resources || []).filter(x => x.id !== el.dataset.id);
      if (await saveGoal(pid)) { render(); toast('Link removed.'); }
    },
    'plan-overdue': () => planOverdue(),
    'plan-overdue-next': () => planOverdueNextWeek(),
    recover: el => recoverDialog(el.dataset.id),
    'close-day': () => closeDayDialog(),
    'backup-export': () => backupExportDialog(),
    'backup-restore': () => backupRestoreDialog(),
    'md-export': () => markdownDialog(),
    diagnostics: () => diagnosticsDialog(),
    'test-reminder': async () => { if (!API.notify) { toast('This version of the app cannot show notifications.'); return; } try { await API.notify({ title: 'My Productivity', body: 'This is how a reminder looks.' }); toast('Test reminder sent. Look at the corner of your screen.'); } catch (e) { toast('Could not send it: ' + errMsg(e)); } },
    'all-today': async () => {
      const us = S.units.filter(u => u.open && !u.arch && !u.timed && u.day && u.day < S.today);
      const prev = us.map(u => ({ id: u.id, day: u.day }));
      for (const u of us) await scheduleUnit(u.id, S.today, true);
      await hardReload();
      const m = dayLoad(S.today);
      toast(us.length + ' moved to today' + (m > limitFor(S.today) ? ', which is now over your limit (' + fmtMin(m) + ').' : '.'), { label: 'Undo', fn: async () => { for (const p of prev) await scheduleUnit(p.id, p.day, true); await hardReload(); } });
    },
    'toggle-complete': async el => { const g = goal(el.dataset.id); g.completed = !g.completed; if (g.completed) g.completedOn = S.today; else delete g.completedOn; if (await saveGoal(el.dataset.id)) { render(); toast(g.completed ? 'Goal achieved. Well done!' : 'Goal reopened.'); } },
    'goal-done': el => completeGoal(el.dataset.id),
    'goal-menu': el => goalMenu(el.dataset.id),
    'goal-log': el => logGoalDialog(el.dataset.id),
    'task-done': async el => { const id = el.dataset.id, t = S.idx[id]; if (!t) return; await setDone(id, true); toast('Done: "' + t.title + '".', { label: 'Undo', fn: () => setDone(id, false) }); },
    'ms-done': async el => {
      const pid = el.dataset.pid, g = goal(pid), m = g.milestones.find(x => x.id === el.dataset.id); if (!m) return;
      const was = m.done || '';
      if (was) delete m.done; else m.done = S.today;
      if (await saveGoal(pid)) { render(); if (!was) celebrate(); toast(was ? 'Checkpoint is open again.' : 'Reached: "' + m.title + '".', was ? undefined : { label: 'Undo', fn: async () => { delete m.done; if (await saveGoal(pid)) render(); } }); }
    },
    'tv-sort': async el => { tview().sort = el.dataset.k; render(); await saveSettings(); },
    'tv-compact': async () => { const v = tview(); v.compact = !v.compact; render(); await saveSettings(); },
    'tv-custom': () => todayCustomDialog(),
    'goals-compact': async () => { S.set.goalsCompact = !S.set.goalsCompact; render(); await saveSettings(); },
    'quick-log': el => quickLogGoal(el.dataset.id, Math.max(5, +el.dataset.m || 15)),
    'day-limit': () => dayLimitDialog(),
    'open-project': async el => {
      if (typeof API.openProject !== 'function') { toast('Open the project from the sidebar in Super Productivity.'); return; }
      try { await API.openProject(el.dataset.id); } catch (e) { toast('Could not open project: ' + errMsg(e)); }
    },
    'not-a-goal': async el => {
      const pid = el.dataset.id, p = projectById(pid);
      S.set.nonGoalIds = S.set.nonGoalIds || {};
      S.set.nonGoalIds[pid] = true;
      if (S.openGoalId === pid) S.openGoalId = null;
      if (await saveSettings()) {
        render();
        toast('"' + (p ? p.title : 'Project') + '" hidden from Goals. Bring it back anytime in Settings.', {
          label: 'Undo',
          fn: async () => { delete S.set.nonGoalIds[pid]; if (await saveSettings()) render(); },
        });
      }
    },
    'dl-all': () => { S.dlAll = !S.dlAll; render(); },
    'toggle-park': async el => {
      const pid = el.dataset.id, g = goal(pid);
      const prev = { paused: g.paused, pausedAt: g.pausedAt, pausedDays: g.pausedDays };
      if (!g.paused) {
        g.paused = true; g.pausedAt = S.today;
      } else {
        if (g.pausedAt) g.pausedDays = (g.pausedDays || 0) + Math.max(0, diffDays(g.pausedAt, S.today));
        g.paused = false; g.pausedAt = '';
      }
      if (await saveGoal(pid)) {
        buildIndex(); render();
        toast(g.paused ? 'Goal parked. Its tasks are hidden from Today and the calendar.' : 'Goal resumed.', {
          label: 'Undo',
          fn: async () => { const gg = goal(pid); gg.paused = prev.paused; gg.pausedAt = prev.pausedAt; gg.pausedDays = prev.pausedDays; if (await saveGoal(pid)) { buildIndex(); render(); } },
        });
      }
    },
    'archive-goal': async el => { const pid = el.dataset.id, g = goal(pid); g.archived = true; if (await saveGoal(pid)) { S.openGoalId = null; buildIndex(); render(); toast('Goal archived. You find it under "Archived goals" at the bottom of the Goals page.', { label: 'Undo', fn: async () => { goal(pid).archived = false; if (await saveGoal(pid)) { buildIndex(); render(); } } }); } },
    'unarchive-goal': async el => { const pid = el.dataset.id; goal(pid).archived = false; if (await saveGoal(pid)) { buildIndex(); render(); toast('Goal is back in your list.'); } },
    'next-step': el => nextStep(el.dataset.id),
    'ms-del': async el => {
      const pid = S.openGoalId, g = goal(pid), id = el.dataset.id, old = g.milestones.find(x => x.id === id), links = {};
      Object.keys(g.taskMs).forEach(k => { if (g.taskMs[k] === id) { links[k] = id; delete g.taskMs[k]; } });
      g.milestones = g.milestones.filter(x => x.id !== id);
      if (await saveGoal(pid)) { render(); toast('Milestone deleted.', { label: 'Undo', fn: async () => { const gg = goal(pid); gg.milestones.push(old); Object.assign(gg.taskMs, links); await saveGoal(pid); render(); } }); }
    },
    bulk: el => bulkDialog(el.dataset.id),
    repeat: el => repeatDialog(el.dataset.id),
    track: el => track(el.dataset.id),
    mv: el => scheduleUnit(el.dataset.id, el.dataset.day),
    move: el => moveDialog(el.dataset.id),
    'add-day': el => dayDialog(el.dataset.day, el.dataset.goal || ''),
    prev: () => shiftCal(-1),
    next: () => shiftCal(1),
    'cal-today': () => { S.calAnchor = S.today; render(); },
    mode: el => { S.calMode = el.dataset.mode; render(); },
    'rv-prev': () => { S.reviewAnchor = addDays(S.reviewAnchor, -7); render(); },
    'rv-next': () => { S.reviewAnchor = addDays(S.reviewAnchor, 7); render(); },
    'rv-today': () => { S.reviewAnchor = S.today; render(); },
    'yr-prev': () => { S.yearAnchor--; render(); },
    'yr-next': () => { S.yearAnchor++; render(); },
    'yr-today': () => { S.yearAnchor = +S.today.slice(0, 4); render(); },
    'mp-prev': () => { const d = new Date(+S.planMonth.slice(0, 4), +S.planMonth.slice(5, 7) - 2, 1); S.planMonth = localDay(d).slice(0, 7); render(); },
    'mp-next': () => { const d = new Date(+S.planMonth.slice(0, 4), +S.planMonth.slice(5, 7), 1); S.planMonth = localDay(d).slice(0, 7); render(); },
    'rv-done': async () => { S.set.lastReviewDay = S.today; if (await saveSettings()) { toast('Review saved. See you next week.'); render(); } },
    'save-settings': async () => {
      const num = (id, d) => { const el = document.getElementById(id); const v = el ? parseInt(el.value, 10) : NaN; return isNaN(v) || v < 0 ? d : v; };
      S.set.dailyLimitMin = num('set-limit', 180); S.set.weekendLimitMin = num('set-wlimit', 180); S.set.weekStart = +document.getElementById('set-ws').value === 0 ? 0 : 1;
      const cm = document.getElementById('set-calmode');
      if (cm && ['auto', 'week', 'month'].indexOf(cm.value) >= 0) {
        S.set.calDefaultMode = cm.value;
        S.calMode = (cm.value === 'week' || cm.value === 'month') ? cm.value : null;
      }
      S.set.defaultEstMin = Math.max(5, num('set-defest', 30));
      const pk = document.getElementById('set-peak');
      if (pk && ['morning', 'afternoon', 'evening'].indexOf(pk.value) >= 0) S.set.peakFocus = pk.value;
      S.set.streakShieldsPerMonth = Math.min(10, num('set-shields', 2));
      const re = document.getElementById('set-realest');
      if (re) S.set.useRealEst = !!re.checked;
      const tm = (id, d) => { const v = document.getElementById(id).value; return /^\d{2}:\d{2}$/.test(v) ? v : d; };
      S.set.reminders = { on: document.getElementById('set-rem').value === '1', morning: tm('set-rem-m', '09:00'), evening: tm('set-rem-e', '20:00') };
      const th = document.getElementById('set-theme');
      if (th && ['auto', 'light', 'dark'].indexOf(th.value) >= 0) S.set.themeMode = th.value;
      applyAppearance();
      const nonGoals = {};
      document.querySelectorAll('[data-goal-proj]').forEach(cb => { if (!cb.checked) nonGoals[cb.dataset.goalProj] = true; });
      S.set.nonGoalIds = nonGoals;
      if (await saveSettings()) toast('Settings saved.');
    },
  };
  function shiftCal(dir) {
    const d = parseDay(S.calAnchor);
    S.calAnchor = S.calMode === 'month' ? localDay(new Date(d.getFullYear(), d.getMonth() + dir, 1)) : addDays(S.calAnchor, 7 * dir);
    render();
  }
  document.querySelector('.tabs').addEventListener('click', e => {
    const cmdBtn = e.target.closest('#cmd-btn');
    if (cmdBtn) { openCommandBar(); return; }
    const b = e.target.closest('.tab[data-tab]'); if (!b) return;
    S.tab = b.dataset.tab; if (S.tab === 'goals') S.openGoalId = null; render();
  });
  const fabBtn = document.getElementById('fab-add');
  if (fabBtn) fabBtn.addEventListener('click', () => quickFabDialog());
  view.addEventListener('click', async e => {
    const ac = e.target.closest('[data-accent]');
    if (ac && view.contains(ac)) {
      e.preventDefault();
      S.set.accent = ac.dataset.accent || '';
      applyAppearance();
      view.querySelectorAll('[data-accent]').forEach(x => x.classList.toggle('on', x === ac));
      await saveSettings();
      return;
    }
    const gc = e.target.closest('[data-goal-col]');
    if (gc && view.contains(gc) && S.openGoalId && typeof API.updateProject === 'function') {
      e.preventDefault();
      const pid = S.openGoalId, p = projectById(pid), col = gc.dataset.goalCol;
      if (p && col) {
        try {
          await API.updateProject(pid, { theme: Object.assign({}, p.theme || {}, { primary: col }) });
          p.theme = Object.assign({}, p.theme || {}, { primary: col });
          S.sig = signature();
          render();
          toast('Goal colour updated.');
        } catch (err) { toast('Could not update colour: ' + errMsg(err)); }
      }
      return;
    }
    if (e.target.closest('input,select,textarea,label,summary')) return;
    const el = e.target.closest('[data-act]'); if (!el || !view.contains(el)) return;
    const fn = acts[el.dataset.act]; if (fn) { e.preventDefault(); fn(el, e); }
  });
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') { e.preventDefault(); openCommandBar(); return; }
    if (e.key === 'Escape' && modalRoot.innerHTML) { e.preventDefault(); closeModal(); return; }
    if (e.key === 'Tab' && modalRoot.innerHTML) {
      const f = modalRoot.querySelectorAll('button:not([disabled]),input:not([disabled]),select,textarea,[tabindex="0"]'); if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('role') === 'button' && e.target.tagName !== 'BUTTON') { e.preventDefault(); e.target.click(); }
  });

  // goal settings are saved in place (no full redraw), so focus and clicks are never lost
  async function saveGoalFields() {
    const pid = S.openGoalId; if (!pid) return;
    const g = goal(pid), val = id => { const el = document.getElementById(id); return el ? el.value : null; };
    const titleStr = val('g-title');
    if (titleStr !== null && titleStr.trim() && typeof API.updateProject === 'function') {
      const p = projectById(pid), nextTitle = titleStr.trim().slice(0, 80);
      if (p && p.title !== nextTitle) {
        try { await API.updateProject(pid, { title: nextTitle }); p.title = nextTitle; S.sig = signature(); } catch (err) { /* ignore */ }
      }
    }
    const dl = val('g-deadline'), st = val('g-start');
    if (dl !== null && (dl === '' || validDay(dl))) { if (dl && !g.deadline && !g.startDay && !st) g.startDay = S.today; g.deadline = dl; }
    if (st !== null && (st === '' || validDay(st))) g.startDay = st || g.startDay;
    const why = val('g-why'); if (why !== null) g.why = why.trim();
    const pri = val('g-pri'); if (pri !== null && PRI[+pri]) g.priority = +pri;
    const cat = val('g-cat'); if (cat !== null) g.category = cat.trim().slice(0, 30);
    const gIcon = val('g-icon'); if (gIcon !== null) g.icon = gIcon.trim().slice(0, 8);
    const total = val('g-total'); if (total !== null) g.measure.total = Math.max(0, +total || 0);
    const unit = val('g-unit'); if (unit !== null) g.measure.unit = unit.trim();
    const weekly = val('g-weekly'); if (weekly !== null) g.measure.weekly = Math.max(0, +weekly || 0);
    const minDay = val('g-minday'); if (minDay !== null) g.minDay = Math.max(0, Math.round(+minDay || 0));
    const examTgt = val('g-exam-tgt'); if (examTgt !== null && +examTgt > 0) g.examTarget = Math.min(g.examScale || 10, +examTgt);
    const skillsStr = val('g-skills'), skillsChanged = skillsStr !== null;
    if (skillsChanged) g.skills = skillsStr.split(',').map(x => x.trim()).filter(Boolean).slice(0, 8);
    const type = val('g-type'), typeChanged = type && type !== g.measure.type;
    if (typeChanged) g.measure.type = type;
    const mode = val('g-mode'), modeChanged = mode !== null && mode !== g.mode;
    if (modeChanged) g.mode = mode;
    await saveGoal(pid);
    if (typeChanged || modeChanged || skillsChanged) render(); else { refreshSummary(); const s = document.getElementById('g-start'); if (s && !s.value && g.startDay) s.value = g.startDay; }
  }
  view.addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.done) { setDone(t.dataset.done, t.checked); return; }
    if (t.dataset.sched !== undefined) {
      if (t.value && !validDay(t.value)) return; // still typing the year
      const ok = await scheduleUnit(t.dataset.sched, t.value || null);
      if (!ok) render();
      return;
    }
    if (t.dataset.ms !== undefined) { const g = goal(S.openGoalId); if (t.value) g.taskMs[t.dataset.ms] = t.value; else delete g.taskMs[t.dataset.ms]; if (await saveGoal(S.openGoalId)) render(); return; }
    if (t.dataset.jobStage) {
      const pid = t.dataset.pid || S.openGoalId, g = goal(pid);
      const it = (g.jobItems || []).find(x => x.id === t.dataset.jobStage);
      if (it) { it.stage = t.value; if (await saveGoal(pid)) render(); }
      return;
    }
    if (t.id === 'set-theme' && ['auto', 'light', 'dark'].indexOf(t.value) >= 0) {
      S.set.themeMode = t.value;
      applyAppearance();
      await saveSettings();
      return;
    }
    if (/^g-(title|deadline|start|why|total|unit|weekly|type|pri|cat|icon|minday|mode|exam-tgt|skills)$/.test(t.id)) { saveGoalFields(); return; }
    if (t.dataset.msTitle || t.dataset.msDate) {
      const g = goal(S.openGoalId), id = t.dataset.msTitle || t.dataset.msDate;
      if (t.dataset.msDate && t.value && !validDay(t.value)) return;
      g.milestones.forEach(x => { if (x.id === id) { if (t.dataset.msTitle) x.title = t.value.trim() || x.title; else x.date = t.value; } });
      await saveGoal(S.openGoalId); refreshSummary(); return;
    }
    if (t.id === 'side-filter') { S.sideFilter = t.value; render(); }
    if (t.id === 'goal-sort') { S.goalSort = t.value; render(); }
    if (t.dataset.rn) { const k = weekRange(S.reviewAnchor || S.today)[0], o = Object.assign({}, S.set.reviewNotes[k] || {}); o[t.dataset.rn] = t.value.trim(); if (o.good || o.bad || o.next) S.set.reviewNotes[k] = o; else delete S.set.reviewNotes[k]; if (await saveSettings()) toast('Note saved.'); return; }
    if (t.id === 'heat-goal') { S.heatGoal = t.value; render(); }
    if (t.dataset.mp !== undefined) { const g = goal(t.dataset.mp), v = Math.max(0, +t.value || 0); if (v) g.monthPlan[S.planMonth] = v; else delete g.monthPlan[S.planMonth]; if (await saveGoal(t.dataset.mp)) render(); return; }
    if (t.dataset.goalProj) {
      S.set.nonGoalIds = S.set.nonGoalIds || {};
      if (t.checked) delete S.set.nonGoalIds[t.dataset.goalProj];
      else S.set.nonGoalIds[t.dataset.goalProj] = true;
      await saveSettings();
      return;
    }
  });
  view.addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, pid = S.openGoalId;
    if (f.id === 'ms-add') {
      const g = goal(pid), title = document.getElementById('ms-new-title').value.trim(), date = document.getElementById('ms-new-date').value;
      if (!title) return;
      if (date && !validDay(date)) { toast('That milestone date is not valid.'); return; }
      g.milestones.push({ id: uid(), title, date });
      if (await saveGoal(pid)) { render(); if (date && g.deadline && date > g.deadline) toast('Heads up: this milestone is after the goal deadline.'); }
    } else if (f.id === 'qa') {
      const title = document.getElementById('qa-title').value.trim(); if (!title) return;
      const day = document.getElementById('qa-day').value, msEl = document.getElementById('qa-ms'), enEl = document.getElementById('qa-en'), skEl = document.getElementById('qa-skill');
      if (day && !validDay(day)) { toast('That date is not valid.'); return; }
      if (await createTask({ title, projectId: pid, minutes: +document.getElementById('qa-min').value || 0, dueDay: day || null, milestoneId: msEl ? msEl.value : '', energy: enEl ? enEl.value : '', skill: skEl ? skEl.value : '' })) {
        toast('Task added.'); const i = document.getElementById('qa-title'); if (i) i.focus();
      }
    } else if (f.id === 'gn-form') {
      const inp = document.getElementById('gn-text'), txt = inp ? inp.value.trim() : '';
      if (!txt || !pid) return;
      if (await addGoalNote(pid, txt, '')) { render(); toast('Study note saved.'); }
    } else if (f.id === 'gr-form') {
      const tEl = document.getElementById('gr-title'), uEl = document.getElementById('gr-url');
      const title = tEl ? tEl.value.trim() : '', rawUrl = uEl ? uEl.value.trim() : '';
      if (!pid || !rawUrl) return;
      if (!safeUrl(rawUrl)) { toast('Enter a valid web link (e.g. https://…).'); return; }
      if (await addGoalResource(pid, title, rawUrl)) { render(); toast('Link pinned.'); }
    }
  });

  // drag and drop (mouse); touch screens use the tap dialog
  view.addEventListener('dragstart', e => {
    const c = e.target.closest && e.target.closest('.chip[data-task]'); if (!c || c.getAttribute('draggable') !== 'true') return;
    dragId = c.dataset.task; e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', dragId); } catch (err) { /* ignore */ }
  });
  view.addEventListener('dragover', e => {
    const d = e.target.closest && e.target.closest('.day[data-day]'); if (!d || !dragId) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    document.querySelectorAll('.dragover').forEach(x => { if (x !== d) x.classList.remove('dragover'); });
    d.classList.add('dragover');
  });
  view.addEventListener('dragleave', e => { const d = e.target.closest && e.target.closest('.day[data-day]'); if (d && !d.contains(e.relatedTarget)) d.classList.remove('dragover'); });
  view.addEventListener('drop', e => {
    const d = e.target.closest && e.target.closest('.day[data-day]'); if (!d || !dragId) return;
    e.preventDefault(); d.classList.remove('dragover');
    const id = dragId; dragId = null;
    const u = S.unitById[id]; if (u && u.day === d.dataset.day) return;
    scheduleUnit(id, d.dataset.day);
  });
  view.addEventListener('dragend', () => { dragId = null; document.querySelectorAll('.dragover').forEach(x => x.classList.remove('dragover')); });

  function applyNavIntent() {
    try {
      const raw = localStorage.getItem('gc_nav_intent');
      if (!raw) return false;
      localStorage.removeItem('gc_nav_intent');
      const it = JSON.parse(raw);
      if (!it || (it.at && Date.now() - it.at > 15000)) return false;
      if (it.tab) S.tab = it.tab;
      if (it.goalId && projectById(it.goalId)) { S.tab = 'goals'; S.openGoalId = it.goalId; }
      return true;
    } catch (e) { return false; }
  }
  function renderTaskDetailEmbed(taskId) {
    document.body.classList.add('td-embed');
    const t = S.idx[taskId];
    if (!t) { view.innerHTML = '<div class="td-strip muted">Task not found in active goals.</div>'; return; }
    const pid = projectOf(t), p = pid ? projectById(pid) : null;
    if (!p || isNonGoal(pid)) { view.innerHTML = '<div class="td-strip muted">This task is not part of a tracked goal.</div>'; return; }
    const st = status(pid), g = st.g, mid = msOf(g, t), ms = mid ? g.milestones.find(m => m.id === mid) : null;
    view.innerHTML = '<div class="td-strip" style="--gc:' + h(colorOf(pid)) + '"><div class="row"><b>' + h(p.title) + '</b>' + badge(st) + '<span class="spacer"></span><span class="small muted">' + st.pct + '% done</span></div>' +
      (ms ? '<div class="small" style="margin-top:4px">' + ic('milestone') + ' Milestone: <b>' + h(ms.title) + '</b>' + (ms.date ? ' (' + h(fmtDay(ms.date)) + ')' : '') + '</div>' : '') +
      (g.why ? '<div class="small muted" style="margin-top:4px">Why: ' + h(g.why) + '</div>' : '') + '</div>';
  }

  // ---------- boot ----------
  let hooked = false;
  async function boot(isRetry) {
    if (!API) { S.loading = false; S.error = 'Open this from inside Super Productivity.'; render(); return; }
    S.loading = true; S.error = null; render();
    try {
      await loadActive(); await loadArchive(); buildIndex();
      await loadData(); buildIndex();
      S.sig = signature();
      applyNavIntent();
    } catch (e) {
      S.error = 'Could not load your goals and tasks (' + errMsg(e) + '). Nothing has been changed.';
    }
    S.loading = false;
    const td = API && API.cfg && API.cfg.taskDetail;
    if (!S.error && td && td.blockId === 'goal-context' && td.taskId) {
      renderTaskDetailEmbed(td.taskId);
      return;
    }
    render();
    if (hooked) return; hooked = true;
    bindSwipeGestures();
    initPwa();
    const reg = (name, fn) => { try { const r = API.registerHook(name, fn); if (r && r.catch) r.catch(() => {}); } catch (e) { /* not on this host version */ } };
    reg('dataChanged', () => scheduleRefresh());
    reg('anyTaskUpdate', () => scheduleRefresh());
    reg('projectListUpdate', () => scheduleRefresh({ data: true }));
    reg('dayChange', () => scheduleRefresh({ full: true }));
    reg('finishDay', () => scheduleRefresh({ full: true }));
    reg('persistedDataChanged', () => scheduleRefresh({ data: true }));
    window.addEventListener('focus', () => { if (applyNavIntent()) render(); scheduleRefresh(); });
    if (window.matchMedia) { const mq = window.matchMedia('(max-width: 800px)'); const on = () => { if (S.tab === 'calendar' && !busy()) render(); }; if (mq.addEventListener) mq.addEventListener('change', on); }
  }
  let started = false;
  const start = () => { if (!started) { started = true; boot(); } };
  if (API && API.onReady) { try { API.onReady(start); } catch (e) { /* ignore */ } setTimeout(start, 1500); } else start();
