  // ---------- mutations ----------
  function schedTarget(u) { return u; }
  async function scheduleUnit(id, day, quiet) {
    const u = S.unitById[id] || (S.idx[id] ? { id, t: S.idx[id], pid: projectOf(S.idx[id]), arch: S.idx[id]._arch, timed: !!S.idx[id].dueWithTime, day: ownDay(S.idx[id]) } : null);
    if (!u) return false;
    if (u.arch) { toast('This task is archived and can no longer be changed.'); return false; }
    if (u.timed) { toast('This task has a fixed time or reminder. Reschedule it in Super Productivity itself.'); return false; }
    if (day && !validDay(day)) return false;
    const g = u.pid ? goal(u.pid) : null;
    if (!quiet && day && g) {
      if (g.deadline && day > g.deadline) {
        const ok = await confirmBox('After the deadline', '"' + u.t.title + '" would land on ' + fmtDay(day) + ', after the goal deadline (' + fmtDay(g.deadline) + '). Schedule anyway?');
        if (!ok) return false;
      } else {
        const mid = msOf(g, u.t);
        const ms = mid ? g.milestones.find(m => m.id === mid) : null;
        if (ms && ms.date && !ms.done && day > ms.date) {
          const ok = await confirmBox('After milestone date', '"' + u.t.title + '" would land on ' + fmtDay(day) + ', after checkpoint "' + ms.title + '" (' + fmtDay(ms.date) + '). Schedule anyway?');
          if (!ok) return false;
        }
      }
    }
    try {
      await API.updateTask(u.id, { dueDay: day || null });
      u.t.dueDay = day || null; buildIndex(); S.sig = signature();
      if (!quiet) {
        render();
        if (day) { const m = dayLoad(day); if (m > limitFor(day)) toast(fmtDay(day) + ' is now at ' + fmtMin(m) + ', above your ' + fmtMin(limitFor(day)) + ' limit.'); }
      }
      return true;
    } catch (e) { toast('Could not reschedule: ' + errMsg(e)); return false; }
  }
  async function setDone(id, isDone) {
    const t = S.idx[id]; if (!t) return;
    if (t._arch) { toast('This task is archived and can no longer be changed.'); render(); return; }
    try { await API.updateTask(id, { isDone: isDone }); t.isDone = isDone; if (isDone) t.doneOn = Date.now(); buildIndex(); S.sig = signature(); render(); }
    catch (e) { toast('Could not update the task: ' + errMsg(e)); render(); }
  }
  async function logTime(id, minutes) {
    const t = S.idx[id]; if (!t) return;
    if (t._arch) { toast('This task is archived and can no longer be changed.'); return; }
    const prev = Object.assign({}, t.timeSpentOnDay || {}), next = Object.assign({}, prev);
    next[S.today] = Math.max(0, (next[S.today] || 0) + minutes * 60000);
    const sum = o => Object.keys(o).reduce((a, d) => a + (+o[d] || 0), 0);
    const apply = async o => { await API.updateTask(id, { timeSpentOnDay: o, timeSpent: sum(o) }); t.timeSpentOnDay = o; t.timeSpent = sum(o); buildIndex(); S.sig = signature(); render(); };
    try {
      await apply(next);
      toast(minutes + ' minutes logged on "' + t.title + '".', { label: 'Undo', fn: async () => { try { await apply(prev); } catch (e) { toast('Could not undo: ' + errMsg(e)); } } });
    } catch (e) { toast('Could not log the time: ' + errMsg(e)); }
  }
  async function createTask(o) {
    const g = o.projectId ? goal(o.projectId) : null;
    if (o.dueDay && g && g.deadline && o.dueDay > g.deadline && !o.quiet) {
      const ok = await confirmBox('After the deadline', 'This date is after the goal deadline (' + fmtDay(g.deadline) + '). Add anyway?');
      if (!ok) return null;
    }
    try {
      const id = await API.addTask({ title: o.title, projectId: o.projectId || null, timeEstimate: Math.max(0, Math.round((o.minutes || 0) * 60000)), dueDay: o.dueDay || null, isIgnoreShortSyntax: true });
      if (o.milestoneId && id && o.projectId) { goal(o.projectId).taskMs[id] = o.milestoneId; S.idx[id] = S.idx[id] || { id }; await saveGoal(o.projectId); }
      if (!o.quiet) await hardReload();
      return id || true;
    } catch (e) { toast('Could not add the task: ' + errMsg(e)); return null; }
  }
  async function track(id) {
    if (!API.startTracking || typeof API.startTracking !== 'function') { toast('Your Super Productivity version cannot start the timer from here.'); return; }
    const t = S.idx[id];
    if (t) {
      if (t._arch) { toast('Archived tasks cannot be timed.'); return; }
      if (t.isDone) { toast('This task is already done. Untick it first if you want to time it again.'); return; }
      const subs = (t.subTaskIds || []).map(k => S.idx[k]).filter(Boolean);
      if (subs.length) {
        const nextSub = subs.find(s => !s.isDone);
        if (!nextSub) { toast('All subtasks are already done.'); return; }
        id = nextSub.id;
      }
    }
    try { await API.startTracking(id); toast('Timer started. Stop it from the top bar of the app.'); }
    catch (e) { toast('Could not start the timer: ' + errMsg(e)); }
  }
  async function logCount(pid, n) {
    const g = goal(pid); const v = Math.max(0, (+g.log[S.today] || 0) + n);
    if (v) g.log[S.today] = v; else delete g.log[S.today];
    if (await saveGoal(pid)) render();
  }
  async function quickLogGoal(pid, mins) {
    const ts = (S.leaves[pid] || []).filter(t => !t.isDone && !t._arch);
    if (!ts.length) { toast('Add an open task to this goal first so time can be logged.'); dayDialog(S.today, pid); return; }
    const st = status(pid), nx = st.next;
    const tid = nx ? (nx.kind === 'parent' && nx.subs.find(q => !q.isDone) ? nx.subs.find(q => !q.isDone).id : nx.id) : ts[0].id;
    await logTime(tid, mins);
  }

  // spread tasks over days without going past each day's limit
  function makePlan(units, from, boundOf) {
    const load = {}, L = d => (d in load) ? load[d] : (load[d] = dayLoad(d));
    const out = [];
    units.forEach(u => {
      const m = Math.max(u.min || 30, 5);
      let bound = boundOf(u), late = false;
      if (!bound || bound < from) { late = !!bound; bound = addDays(from, 13); }
      if (diffDays(from, bound) > 366) bound = addDays(from, 366);
      let chosen = null;
      for (let d = from; d <= bound; d = addDays(d, 1)) { if (limitFor(d) > 0 && L(d) + m <= limitFor(d)) { chosen = d; break; } }
      let over = false;
      if (!chosen) { over = true; chosen = from; for (let d = from; d <= bound; d = addDays(d, 1)) { if (L(d) - limitFor(d) < L(chosen) - limitFor(chosen)) chosen = d; } }
      load[chosen] = L(chosen) + m;
      out.push({ u, day: chosen, over, late, m });
    });
    return out;
  }
  function planPreview(title, plan, intro) {
    if (!plan.length) { toast('Nothing to plan.'); return; }
    const byDay = {}; plan.forEach(p => (byDay[p.day] = byDay[p.day] || []).push(p));
    const over = plan.filter(p => p.over).length, late = plan.filter(p => p.late).length;
    openModal('<h3>' + h(title) + '</h3><p class="small muted">' + h(intro) + '</p>' +
      '<div class="plan-list">' + Object.keys(byDay).sort().map(d => '<div class="grp"><div class="gh">' + h(fmtDay(d)) + '</div>' +
        byDay[d].map(p => '<div class="small">• ' + h(p.u.t.title) + ' <span class="muted">' + fmtMin(p.m) + '</span>' + (p.over ? ' <span class="warn">over limit</span>' : '') + '</div>').join('') + '</div>').join('') + '</div>' +
      (over ? '<p class="warn">' + over + ' task' + (over > 1 ? 's do' : ' does') + ' not fit within your daily limit before the target date.</p>' : '') +
      (late ? '<p class="warn">' + late + ' task' + (late > 1 ? 's have' : ' has') + ' a milestone or deadline already in the past, so they go into the next two weeks.</p>' : '') +
      '<div class="btns"><button class="btn-primary" data-ok>Apply plan</button><button class="btn-text" data-x>Cancel</button></div>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-ok]').onclick = async () => {
        closeModal();
        const prev = plan.map(p => ({ id: p.u.id, day: p.u.day || null }));
        let n = 0;
        for (const p of plan) { if (await scheduleUnit(p.u.id, p.day, true)) n++; }
        await hardReload();
        toast(n + ' task' + (n === 1 ? '' : 's') + ' scheduled.', { label: 'Undo', fn: async () => { for (const p of prev) await scheduleUnit(p.id, p.day, true); await hardReload(); toast('Plan undone.'); } });
      };
    });
  }
  function planGoal(pid) {
    const g = goal(pid), st = status(pid);
    const msDate = {}; g.milestones.forEach(m => { msDate[m.id] = m.date || ''; });
    const units = st.backlog.filter(u => !u.timed).slice().sort((a, b) => {
      const x = msDate[msOf(g, a.t)] || '9999', y = msDate[msOf(g, b.t)] || '9999';
      return x < y ? -1 : x > y ? 1 : (a.t.created || 0) - (b.t.created || 0);
    });
    if (!units.length) { toast('No unscheduled tasks in this goal. Add some first.'); return; }
    const plan = makePlan(units, S.today, u => msDate[msOf(g, u.t)] || g.deadline || addDays(S.today, 28));
    planPreview('Plan it for me', plan, 'Each unscheduled task gets the earliest day with room, before its milestone or the deadline. Tasks without an estimate count as 30 minutes.');
  }
  function planOverdueNextWeek() {
    const units = S.units.filter(u => u.open && !u.arch && !u.timed && u.day && u.day < S.today);
    const start = addDays(weekRange(S.today)[1], 1), end = addDays(start, 6);
    planPreview('Move slipped tasks to next week', makePlan(units, start, () => end), 'Slipped tasks are spread over next week (' + fmtDay(start, { month: 'short', day: 'numeric' }) + ' – ' + fmtDay(end, { month: 'short', day: 'numeric' }) + '), within your daily limit.');
  }
  function planOverdue() {
    const units = S.units.filter(u => u.open && !u.arch && !u.timed && u.day && u.day < S.today);
    const end = weekRange(S.today)[1];
    planPreview('Move overdue tasks into this week', makePlan(units, S.today, () => end), 'Overdue tasks are spread over the rest of this week, within your daily limit.');
  }
