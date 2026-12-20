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
    const oldDay = u.day;
    try {
      await API.updateTask(u.id, { dueDay: day || null });
      u.t.dueDay = day || null; buildIndex(); S.sig = signature();
      let stuckN = 0;
      if (!quiet && oldDay && day && day > oldDay && day > S.today) {
        S.set.postponeCounts = S.set.postponeCounts || {};
        stuckN = (S.set.postponeCounts[u.id] || 0) + 1;
        S.set.postponeCounts[u.id] = stuckN;
        if (S.dataOk) saveSettings();
      }
      if (!quiet) {
        render();
        if (stuckN >= 3) {
          toast('You\'ve pushed "' + u.t.title + '" forward ' + stuckN + ' times. Want to break it down?', { label: 'Unstick it', fn: () => procrastinationDialog(u.id) });
        } else if (day) {
          const m = dayLoad(day);
          if (m > limitFor(day)) toast(fmtDay(day) + ' is now at ' + fmtMin(m) + ', above your ' + fmtMin(limitFor(day)) + ' limit.');
        }
      }
      return true;
    } catch (e) { toast('Could not reschedule: ' + errMsg(e)); return false; }
  }
  async function setDone(id, isDone) {
    const t = S.idx[id]; if (!t) return;
    if (t._arch) { toast('This task is archived and can no longer be changed.'); render(); return; }
    try {
      await API.updateTask(id, { isDone: isDone });
      t.isDone = isDone;
      if (isDone) {
        t.doneOn = Date.now();
        if (S.set.postponeCounts && S.set.postponeCounts[id]) { delete S.set.postponeCounts[id]; if (S.dataOk) saveSettings(); }
      }
      buildIndex(); S.sig = signature(); render();
    } catch (e) { toast('Could not update the task: ' + errMsg(e)); render(); }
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
      const id = resolveProjectId(await API.addTask({ title: o.title, projectId: o.projectId || null, timeEstimate: Math.max(0, Math.round((o.minutes || 0) * 60000)), dueDay: o.dueDay || null, isIgnoreShortSyntax: true }));
      if (id && o.projectId && (o.milestoneId || o.skill || (o.energy && ['high', 'med', 'low'].indexOf(o.energy) >= 0))) {
        const gg = goal(o.projectId);
        if (o.milestoneId) gg.taskMs[id] = o.milestoneId;
        if (o.energy && ['high', 'med', 'low'].indexOf(o.energy) >= 0) gg.taskEnergy[id] = o.energy;
        if (o.skill) gg.taskSkill[id] = o.skill;
        S.idx[id] = S.idx[id] || { id };
        await saveGoal(o.projectId);
      }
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

  // Spread tasks over days without going past each day's limit, respecting repeating blocks, dependencies, reality pace, and deep-focus balance.
  function makePlan(units, from, boundOf, opts) {
    opts = opts || {};
    const applyReal = !!opts.applyReality;
    const respectDeps = opts.respectDeps !== false;
    const defMin = S.set.defaultEstMin || 30;
    const load = {}, hiLoad = {};
    const L = d => (d in load) ? load[d] : (load[d] = dayLoad(d) + repeatMinutesOn(d));
    const H = d => {
      if (d in hiLoad) return hiLoad[d];
      return (hiLoad[d] = unitsOn(d).filter(u => u.open && energyOf(u.pid, u.id) === 'high').reduce((a, u) => a + (u.min || defMin), 0));
    };

    // Order units so in-batch prerequisites are scheduled before their dependents; collect units waiting on unscheduled external blockers.
    const inBatch = {};
    units.forEach(u => { inBatch[u.id] = u; });
    const ordered = [], skipped = [], visited = {}, visiting = {}, skippedIds = {};
    const visit = u => {
      if (visited[u.id] || skippedIds[u.id]) return !skippedIds[u.id];
      if (visiting[u.id]) return true;
      visiting[u.id] = 1;
      if (respectDeps && u.pid) {
        const bid = blockerOf(S.goals[u.pid], u.id);
        if (bid && S.idx[bid] && !S.idx[bid].isDone) {
          if (inBatch[bid]) {
            const okB = visit(inBatch[bid]);
            if (!okB) {
              visiting[u.id] = 0; skippedIds[u.id] = 1;
              skipped.push({ u, reason: 'Waiting on "' + S.idx[bid].title + '"' });
              return false;
            }
          } else {
            const bu = S.unitById[bid];
            if (!bu || !bu.day) {
              visiting[u.id] = 0; skippedIds[u.id] = 1;
              skipped.push({ u, reason: 'Waiting on unscheduled "' + S.idx[bid].title + '"' });
              return false;
            }
          }
        }
      }
      visiting[u.id] = 0; visited[u.id] = 1;
      ordered.push(u);
      return true;
    };
    units.forEach(visit);

    const plannedDay = {};
    const out = [];
    ordered.forEach(u => {
      const rawM = Math.max(u.min || defMin, 5);
      const factor = applyReal ? effectiveEstFactor(u.pid) : 1;
      const m = factor !== 1 ? Math.max(5, Math.round((rawM * factor) / 5) * 5) : rawM;
      let startD = from;
      if (respectDeps && u.pid) {
        const bid = blockerOf(S.goals[u.pid], u.id);
        if (bid && S.idx[bid] && !S.idx[bid].isDone) {
          const bDay = plannedDay[bid] || (S.unitById[bid] && S.unitById[bid].day);
          if (bDay && bDay > startD) startD = bDay;
        }
      }
      let bound = boundOf(u), late = false;
      if (!bound || bound < startD) { late = !!bound; bound = addDays(startD, 13); }
      if (diffDays(startD, bound) > 366) bound = addDays(startD, 366);
      const isHigh = energyOf(u.pid, u.id) === 'high';
      let chosen = null;
      if (isHigh) {
        for (let d = startD; d <= bound; d = addDays(d, 1)) {
          if (limitFor(d) > 0 && L(d) + m <= limitFor(d) && H(d) === 0) { chosen = d; break; }
        }
      }
      if (!chosen) {
        for (let d = startD; d <= bound; d = addDays(d, 1)) {
          if (limitFor(d) > 0 && L(d) + m <= limitFor(d)) { chosen = d; break; }
        }
      }
      let over = false;
      if (!chosen) {
        over = true; chosen = startD;
        for (let d = startD; d <= bound; d = addDays(d, 1)) {
          if (L(d) - limitFor(d) < L(chosen) - limitFor(chosen)) chosen = d;
        }
      }
      load[chosen] = L(chosen) + m;
      if (isHigh) hiLoad[chosen] = H(chosen) + m;
      plannedDay[u.id] = chosen;
      out.push({ u, day: chosen, over, late, m, rawM, factor });
    });
    return { items: out, skipped: skipped, loadAfter: load };
  }
  function planPreview(title, makeFn, intro, opts) {
    opts = opts || {};
    const factor = effectiveEstFactor(opts.pid || null);
    const hasFactor = opts.allowReality !== false && Math.abs(factor - 1) >= 0.1;
    let useReal = hasFactor && !!S.set.useRealEst;
    const initial = makeFn(useReal);
    if (!initial.items.length && !initial.skipped.length) { toast('Nothing to plan.'); return; }
    if (!initial.items.length && initial.skipped.length) {
      toast('All ' + initial.skipped.length + ' task' + (initial.skipped.length === 1 ? ' is' : 's are') + ' waiting on unfinished prerequisites.');
      return;
    }

    let current = initial;
    const bodyHtml = res => {
      const plan = res.items, byDay = {};
      plan.forEach(p => (byDay[p.day] = byDay[p.day] || []).push(p));
      const over = plan.filter(p => p.over).length, late = plan.filter(p => p.late).length;
      return '<div class="plan-list">' + Object.keys(byDay).sort().map(d => {
        const tot = res.loadAfter[d] || 0, lim = limitFor(d), rep = repeatMinutesOn(d);
        return '<div class="grp"><div class="gh"><span>' + h(fmtDay(d)) + '</span><span class="plan-cap ' + (tot > lim ? 'danger' : 'muted') + '">' + fmtMin(tot) + ' / ' + fmtMin(lim) + (rep ? ' · incl. ' + fmtMin(rep) + ' repeating' : '') + '</span></div>' +
          byDay[d].map(p => {
            const pr = opts.multiGoal && p.u.pid ? projectById(p.u.pid) : null;
            const en = energyOf(p.u.pid, p.u.id);
            return '<div class="small plan-item">' + (pr ? '<span class="dot" style="background:' + h(colorOf(p.u.pid)) + '"></span>' : '<span>•</span>') +
              '<span>' + h(p.u.t.title) + (pr ? ' <span class="muted">(' + h(pr.title) + ')</span>' : '') + '</span>' +
              (en === 'high' ? '<span class="en-tag high">Deep focus</span>' : '') +
              '<span class="spacer"></span><span class="muted">' + fmtMin(p.m) + '</span>' +
              (p.over ? ' <span class="warn">over limit</span>' : '') + '</div>';
          }).join('') + '</div>';
      }).join('') + '</div>' +
      (over ? '<p class="warn">' + over + ' task' + (over > 1 ? 's do' : ' does') + ' not fit within your daily limit before the target date.</p>' : '') +
      (late ? '<p class="warn">' + late + ' task' + (late > 1 ? 's have' : ' has') + ' a milestone or deadline already in the past, so they go into the next two weeks.</p>' : '') +
      (res.skipped.length ? '<p class="small muted">' + ic('lock') + ' Skipped ' + res.skipped.length + ' locked task' + (res.skipped.length === 1 ? '' : 's') + ': ' + res.skipped.slice(0, 3).map(x => h(x.u.t.title) + ' (' + h(x.reason) + ')').join(', ') + (res.skipped.length > 3 ? '…' : '') + '</p>' : '');
    };

    openModal('<h3>' + h(title) + '</h3><p class="small muted">' + h(intro) + '</p>' +
      (hasFactor ? '<label class="plan-opt"><input type="checkbox" id="pl-real"' + (useReal ? ' checked' : '') + ' /> <span>Adjust durations for my real pace (<b>' + (Math.round(factor * 10) / 10) + '×</b> based on past tasks)</span></label>' : '') +
      '<div id="pl-body">' + bodyHtml(current) + '</div>' +
      '<div class="btns"><button class="btn-primary" data-ok>Apply plan</button><button class="btn-text" data-x>Cancel</button></div>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      const cb = m.querySelector('#pl-real');
      if (cb) {
        cb.onchange = () => {
          useReal = cb.checked;
          current = makeFn(useReal);
          m.querySelector('#pl-body').innerHTML = bodyHtml(current);
        };
      }
      m.querySelector('[data-ok]').onclick = async () => {
        const plan = current.items;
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
    const defMin = S.set.defaultEstMin || 30;
    planPreview('Plan it for me', applyReality => makePlan(units, S.today, u => msDate[msOf(g, u.t)] || g.deadline || addDays(S.today, 28), { applyReality }),
      'Each unscheduled task gets the earliest day with room (after existing tasks and repeating blocks), before its milestone or the deadline. Unestimated tasks count as ' + defMin + ' minutes.',
      { pid: pid });
  }
  function planAllGoals() {
    const activePids = {};
    const msDates = {};
    goalProjects().forEach(p => {
      const g = goal(p.id);
      if (g.completed || g.paused || g.archived) return;
      activePids[p.id] = g;
      const md = {}; g.milestones.forEach(m => { md[m.id] = m.date || ''; });
      msDates[p.id] = md;
    });
    const units = S.units.filter(u => u.open && !u.arch && !u.timed && !u.day && u.pid && activePids[u.pid]);
    if (!units.length) { toast('All active goal tasks already have a day.'); return; }
    units.sort((a, b) => {
      const ga = activePids[a.pid], gb = activePids[b.pid];
      const ma = msDates[a.pid][msOf(ga, a.t)] || '9999', mb = msDates[b.pid][msOf(gb, b.t)] || '9999';
      if (ma !== mb) return ma < mb ? -1 : 1;
      if (ga.priority !== gb.priority) return ga.priority - gb.priority;
      const da = ga.deadline || '9999', db = gb.deadline || '9999';
      if (da !== db) return da < db ? -1 : 1;
      return (a.t.created || 0) - (b.t.created || 0);
    });
    const defMin = S.set.defaultEstMin || 30;
    planPreview('Plan across all goals', applyReality => makePlan(units, S.today, u => {
      const g = activePids[u.pid];
      return (msDates[u.pid] && msDates[u.pid][msOf(g, u.t)]) || (g && g.deadline) || addDays(S.today, 13);
    }, { applyReality }),
      'Schedules unscheduled tasks across all active goals by nearest milestone, goal priority, and deadline — leaving room for tasks and repeating blocks already on each day. Unestimated tasks count as ' + defMin + 'm.',
      { multiGoal: true });
  }
  function planOverdueNextWeek() {
    const units = S.units.filter(u => u.open && !u.arch && !u.timed && u.day && u.day < S.today);
    const start = addDays(weekRange(S.today)[1], 1), end = addDays(start, 6);
    planPreview('Move slipped tasks to next week', applyReality => makePlan(units, start, () => end, { applyReality, respectDeps: false }),
      'Slipped tasks are spread over next week (' + fmtDay(start, { month: 'short', day: 'numeric' }) + ' – ' + fmtDay(end, { month: 'short', day: 'numeric' }) + '), within your daily limit.',
      { multiGoal: true });
  }
  function planOverdue() {
    const units = S.units.filter(u => u.open && !u.arch && !u.timed && u.day && u.day < S.today);
    const end = weekRange(S.today)[1];
    planPreview('Move overdue tasks into this week', applyReality => makePlan(units, S.today, () => end, { applyReality, respectDeps: false }),
      'Overdue tasks are spread over the rest of this week, within your daily limit.',
      { multiGoal: true });
  }
