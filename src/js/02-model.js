  // ---------- model ----------
  function projectById(id) { return S.projects.find(p => p.id === id) || null; }
  function colorOf(pid) { const p = projectById(pid); return (p && p.theme && p.theme.primary) || '#607d8b'; }
  function isNonGoal(pid) { return !!(S.set.nonGoalIds && S.set.nonGoalIds[pid]); }
  function allManagedProjects() { return S.projects.filter(p => !p.isArchived && !p.isHiddenFromMenu && p.id !== INBOX_ID); }
  function allGoalProjects() { return allManagedProjects().filter(p => !isNonGoal(p.id)); }
  // archived goals are out of sight everywhere except the "Archived goals" list
  function goalProjects() { return allGoalProjects().filter(p => !(S.goals[p.id] && S.goals[p.id].archived)); }
  function archivedProjects() { return allGoalProjects().filter(p => S.goals[p.id] && S.goals[p.id].archived); }
  function defGoal() { return { deadline: '', why: '', startDay: '', icon: '', milestones: [], taskMs: {}, deps: {}, taskEnergy: {}, taskSkill: {}, mode: '', jobItems: [], examTarget: 10, examScale: 10, examScores: [], skills: [], notes: [], resources: [], measure: { type: 'tasks', total: 0, unit: '', weekly: 0 }, log: {}, completed: false, paused: false, pausedAt: '', pausedDays: 0, archived: false, category: '', priority: 2, monthPlan: {}, minDay: 0 }; }
  function normGoal(g) {
    const d = defGoal(); g = Object.assign(d, g || {});
    g.measure = Object.assign({ type: 'tasks', total: 0, unit: '', weekly: 0 }, g.measure || {});
    g.icon = typeof g.icon === 'string' ? g.icon.trim().slice(0, 8) : '';
    if (!Array.isArray(g.milestones)) g.milestones = [];
    if (!g.taskMs || typeof g.taskMs !== 'object') g.taskMs = {};
    if (!g.deps || typeof g.deps !== 'object') g.deps = {};
    if (!g.taskEnergy || typeof g.taskEnergy !== 'object') g.taskEnergy = {};
    if (!g.taskSkill || typeof g.taskSkill !== 'object') g.taskSkill = {};
    if (['', 'job', 'exam', 'lang'].indexOf(g.mode) < 0) g.mode = '';
    if (!Array.isArray(g.jobItems)) g.jobItems = [];
    if (!Array.isArray(g.examScores)) g.examScores = [];
    if (!Array.isArray(g.skills)) g.skills = [];
    if (!Array.isArray(g.notes)) g.notes = [];
    if (!Array.isArray(g.resources)) g.resources = [];
    g.examScale = isFinite(+g.examScale) && +g.examScale > 0 ? +g.examScale : 10;
    g.examTarget = isFinite(+g.examTarget) && +g.examTarget > 0 ? Math.min(g.examScale, +g.examTarget) : g.examScale;
    if (!g.log || typeof g.log !== 'object') g.log = {};
    g.priority = [1, 2, 3].indexOf(+g.priority) >= 0 ? +g.priority : 2;
    g.paused = !!g.paused; g.archived = !!g.archived;
    g.pausedAt = typeof g.pausedAt === 'string' && validDay(g.pausedAt) ? g.pausedAt : '';
    g.pausedDays = isFinite(+g.pausedDays) && +g.pausedDays > 0 ? Math.floor(+g.pausedDays) : 0;
    g.minDay = isFinite(+g.minDay) && +g.minDay > 0 ? Math.round(+g.minDay) : 0;
    if (!g.monthPlan || typeof g.monthPlan !== 'object') g.monthPlan = {};
    g.category = typeof g.category === 'string' ? g.category.trim().slice(0, 30) : '';
    return g;
  }
  function goalSkills(g) {
    const arr = (g && Array.isArray(g.skills) ? g.skills : []).map(x => String(x || '').trim()).filter(Boolean);
    return arr.length ? arr : (g && g.mode === 'lang' ? DEF_LANG_SKILLS.slice() : []);
  }
  function skillOf(pid, tid) {
    return (pid && S.goals[pid] && S.goals[pid].taskSkill && S.goals[pid].taskSkill[tid]) || '';
  }
  function skillBreakdown(pid) {
    const g = goal(pid), list = goalSkills(g);
    if (!list.length) return { items: [], basis: 'hours', total: 0, neglected: null };
    const map = {}; list.forEach(k => { map[k] = { name: k, ms: 0, count: 0 }; });
    (S.leaves[pid] || []).forEach(t => {
      const sk = g.taskSkill[t.id] || (t.parentId ? g.taskSkill[t.parentId] : '');
      if (!sk || !map[sk]) return;
      map[sk].ms += (t.timeSpent || 0);
      map[sk].count += 1;
    });
    const totalMs = list.reduce((a, k) => a + map[k].ms, 0);
    const totalCnt = list.reduce((a, k) => a + map[k].count, 0);
    const basis = totalMs > 0 ? 'hours' : 'tasks';
    const total = basis === 'hours' ? totalMs / 3600000 : totalCnt;
    const items = list.map((k, i) => {
      const val = basis === 'hours' ? map[k].ms / 3600000 : map[k].count;
      return { name: k, val: val, pct: total > 0 ? Math.round(val / total * 100) : 0, color: COLORS[i % COLORS.length] };
    });
    const sorted = items.slice().sort((a, b) => a.pct - b.pct);
    const neglected = total > 0 && sorted.length >= 2 && sorted[0].pct <= 12 && sorted[sorted.length - 1].pct >= 45 ? sorted[0] : null;
    return { items, basis, total, neglected };
  }
  function dueFollowUps() {
    const out = [];
    goalProjects().forEach(p => {
      const g = goal(p.id);
      if (g.completed || g.paused || g.mode !== 'job') return;
      (g.jobItems || []).forEach(it => {
        if (it && it.stage === 'applied' && it.followUpOn && validDay(it.followUpOn) && it.followUpOn <= S.today) {
          out.push({ pid: p.id, goal: p.title, color: colorOf(p.id), item: it, daysAgo: it.appliedOn ? diffDays(it.appliedOn, S.today) : 0 });
        }
      });
    });
    return out.sort((a, b) => a.item.followUpOn < b.item.followUpOn ? -1 : 1);
  }
  function totalPausedDays(g) {
    return (g.pausedDays || 0) + (g.paused && g.pausedAt ? Math.max(0, diffDays(g.pausedAt, S.today)) : 0);
  }
  function goal(pid) { return S.goals[pid] || (S.goals[pid] = defGoal()); }
  function tview() { const v = S.set.todayView || (S.set.todayView = { sort: 'priority', compact: false, hide: {} }); if (!v.hide) v.hide = {}; return v; }
  function ownDay(t) { return t.dueDay || (t.dueWithTime ? logicalDay(t.dueWithTime) : null); }
  function projectOf(t) { return t.projectId || (t.parentId && S.idx[t.parentId] ? S.idx[t.parentId].projectId : null) || null; }
  function isRepeat(t) { return !!(t.repeatCfgId || (t.parentId && S.idx[t.parentId] && S.idx[t.parentId].repeatCfgId)); }
  function remMin(t) { return t.isDone ? 0 : Math.max(0, (t.timeEstimate || 0) - (t.timeSpent || 0)) / 60000; }
  function msOf(g, t) { return g.taskMs[t.id] || (t.parentId ? g.taskMs[t.parentId] : '') || ''; }
  function blockerOf(g, tid) { return (g && g.deps && g.deps[tid]) ? g.deps[tid] : ''; }
  function isBlocked(pid, tid) {
    if (!pid || !tid) return false;
    const bid = blockerOf(S.goals[pid], tid);
    return !!(bid && S.idx[bid] && !S.idx[bid].isDone);
  }
  function createsDepCycle(g, tid, blockerId) {
    if (!tid || !blockerId) return false;
    if (tid === blockerId) return true;
    const seen = {}; let cur = blockerId;
    while (cur && !seen[cur]) {
      if (cur === tid) return true;
      seen[cur] = 1;
      cur = g && g.deps ? g.deps[cur] : '';
    }
    return false;
  }
  function energyOf(pid, tid) {
    const e = pid && S.goals[pid] && S.goals[pid].taskEnergy ? S.goals[pid].taskEnergy[tid] : '';
    return (e === 'high' || e === 'med' || e === 'low') ? e : '';
  }

  // A "unit" is something you schedule: a task without subtasks, a subtask with its own day,
  // or a parent task standing in for its subtasks that have no day of their own.
  function buildIndex() {
    S.idx = {}; S.leaves = {}; S.units = []; S.unitsBy = {}; S.unitById = {};
    S.archived.forEach(t => { t._arch = true; S.idx[t.id] = t; });
    S.tasks.forEach(t => { t._arch = false; S.idx[t.id] = t; });
    const all = Object.keys(S.idx).map(k => S.idx[k]);
    const push = (t, kind, subs) => {
      const u = { id: t.id, t: t, kind: kind, subs: subs || [], pid: projectOf(t), day: ownDay(t), open: !t.isDone, arch: t._arch, timed: !!t.dueWithTime };
      u.min = kind === 'parent' ? u.subs.reduce((a, s) => a + remMin(s), 0) : remMin(t);
      if (kind === 'parent' && !u.subs.length) u.min = remMin(t);
      S.unitById[u.id] = u;
      // tasks of a parked goal stay out of Today and the calendar
      if (!(u.pid && S.goals[u.pid] && (S.goals[u.pid].paused || S.goals[u.pid].archived))) S.units.push(u);
      if (u.pid) (S.unitsBy[u.pid] = S.unitsBy[u.pid] || []).push(u);
    };
    all.forEach(t => {
      const kids = (t.subTaskIds || []).map(id => S.idx[id]).filter(Boolean);
      const pid = projectOf(t);
      // Leaf tasks only (never double-count a parent task whose subtasks hold the time/work)
      if (!kids.length && !(t.subTaskIds && t.subTaskIds.length) && pid) (S.leaves[pid] = S.leaves[pid] || []).push(t);
      else if (!kids.length && pid) (S.leaves[pid] = S.leaves[pid] || []).push(t);
      if (t.parentId && S.idx[t.parentId]) { if (ownDay(t)) push(t, 'sub'); return; }
      if (!kids.length) { push(t, 'leaf'); return; }
      const inh = kids.filter(s => !ownDay(s));
      if (inh.length) push(t, 'parent', inh);
    });
  }
  function baseLimitFor(day) { const d = parseDay(day).getDay(); return (d === 0 || d === 6) ? S.set.weekendLimitMin : S.set.dailyLimitMin; }
  function limitFor(day) {
    const ov = S.set.dayLimitOverride;
    if (ov && ov.day === day && typeof ov.min === 'number' && ov.min >= 0) return ov.min;
    return baseLimitFor(day);
  }
  function unitsOn(day) { return S.units.filter(u => u.day === day); }
  function dayLoad(day) { return unitsOn(day).filter(u => u.open).reduce((a, u) => a + u.min, 0); }
  function repeatOccursOn(cfg, day) {
    if (!cfg || cfg.isPaused || !(cfg.defaultEstimate > 0)) return false;
    if (cfg.projectId && S.goals[cfg.projectId] && (S.goals[cfg.projectId].paused || S.goals[cfg.projectId].archived)) return false;
    if (cfg.startDate && validDay(cfg.startDate) && day < cfg.startDate) return false;
    if (cfg.repeatUntilDay && validDay(cfg.repeatUntilDay) && day > cfg.repeatUntilDay) return false;
    const every = Math.max(1, +cfg.repeatEvery || 1);
    const cyc = String(cfg.repeatCycle || 'WEEKLY').toUpperCase();
    const dt = parseDay(day);
    if (cyc === 'DAILY') {
      if (cfg.startDate && validDay(cfg.startDate)) return diffDays(cfg.startDate, day) % every === 0;
      return true;
    }
    if (cyc === 'WEEKLY') {
      if (!cfg[WD[dt.getDay()]]) return false;
      if (every > 1 && cfg.startDate && validDay(cfg.startDate)) {
        const wks = Math.floor(diffDays(wkStart(cfg.startDate), wkStart(day)) / 7);
        return wks >= 0 && wks % every === 0;
      }
      return true;
    }
    if (cyc === 'MONTHLY') {
      const ref = cfg.startDate && validDay(cfg.startDate) ? parseDay(cfg.startDate) : parseDay(S.today);
      if (dt.getDate() !== ref.getDate()) return false;
      const mos = (dt.getFullYear() - ref.getFullYear()) * 12 + (dt.getMonth() - ref.getMonth());
      return mos >= 0 && mos % every === 0;
    }
    if (cyc === 'YEARLY') {
      const ref = cfg.startDate && validDay(cfg.startDate) ? parseDay(cfg.startDate) : parseDay(S.today);
      return dt.getDate() === ref.getDate() && dt.getMonth() === ref.getMonth() && ((dt.getFullYear() - ref.getFullYear()) % every === 0);
    }
    return false;
  }
  function repeatMinutesOn(day) {
    if (!S.repeatCfgs || !S.repeatCfgs.length || day <= S.today) return 0;
    const existing = {};
    unitsOn(day).forEach(u => { if (u.t && u.t.repeatCfgId) existing[u.t.repeatCfgId] = 1; });
    let mins = 0;
    S.repeatCfgs.forEach(cfg => {
      if (cfg && cfg.id && !existing[cfg.id] && repeatOccursOn(cfg, day)) mins += cfg.defaultEstimate / 60000;
    });
    return mins;
  }

  function valueIn(pid, a, b) {
    const g = goal(pid), ls = S.leaves[pid] || [];
    if (g.measure.type === 'hours') {
      let ms = 0;
      ls.forEach(t => { const o = t.timeSpentOnDay || {}; Object.keys(o).forEach(d => { if (d >= a && d <= b && typeof o[d] === 'number') ms += o[d]; }); });
      return ms / 3600000;
    }
    if (g.measure.type === 'count') return Object.keys(g.log).reduce((s, d) => s + (d >= a && d <= b ? (+g.log[d] || 0) : 0), 0);
    return ls.filter(t => { if (!t.isDone || !t.doneOn) return false; const d = logicalDay(t.doneOn); return d >= a && d <= b; }).length;
  }
  function spentMs(pid, a, b) {
    let ms = 0;
    (S.leaves[pid] || []).forEach(t => { const o = t.timeSpentOnDay || {}; Object.keys(o).forEach(d => { if ((!a || d >= a) && (!b || d <= b) && typeof o[d] === 'number') ms += o[d]; }); });
    return ms;
  }
  // Over finished tasks that had an estimate and tracked time: how much longer they really took.
  function estAccuracy(pid) {
    let est = 0, real = 0, cnt = 0;
    const list = pid ? (S.leaves[pid] || []) : Object.keys(S.leaves).reduce((a, k) => a.concat(S.leaves[k]), []);
    list.forEach(t => { if (t.isDone && t.timeEstimate > 0 && t.timeSpent > 0) { est += t.timeEstimate; real += t.timeSpent; cnt++; } });
    return cnt >= 2 ? { ratio: real / est, n: cnt } : null;
  }
  function effectiveEstFactor(pid) {
    const acc = (pid && estAccuracy(pid)) || estAccuracy(null);
    if (!acc) return 1;
    return clamp(Math.round(acc.ratio * 20) / 20, 0.75, 2.0);
  }
  function elapsedText(st) {
    const g = st.g; if (!g.startDay) return '';
    const f = fmtDay(g.startDay, { day: 'numeric', month: 'short' });
    if (!g.deadline || g.deadline <= g.startDay) return 'Started ' + h(f);
    const pd = totalPausedDays(g);
    const total = Math.max(1, diffDays(g.startDay, g.deadline) + 1 - pd);
    const day = clamp(diffDays(g.startDay, S.today) + 1 - pd, 0, total);
    return 'Started ' + h(f) + ' · day ' + day + ' of ' + total + (pd ? ' (' + pd + 'd parked)' : '') + ' · ' + Math.round(day / total * 100) + '% of active time used · ' + st.pct + '% done';
  }
  function factsHtml(pid, st) {
    const wr = weekRange(S.today), m0 = S.today.slice(0, 8) + '01', acc = estAccuracy(pid), el = elapsedText(st);
    const hrs = ms => fmtMin(ms / 60000), tot = spentMs(pid);
    let s = '<div class="facts">';
    if (el) s += '<div>' + ic('calendar') + ' ' + el + '</div>';
    s += '<div>' + ic('clock') + ' Time spent: <b>' + hrs(spentMs(pid, wr[0], wr[1])) + '</b> this week · <b>' + hrs(spentMs(pid, m0, S.today)) + '</b> this month · <b>' + hrs(tot) + '</b> in total</div>';
    if (acc) s += '<div>' + ic('chart') + ' Finished tasks took <b>' + (Math.round(acc.ratio * 10) / 10) + '×</b> your estimate (' + acc.n + ' tasks). ' +
      (acc.ratio > 1.15 ? 'Plan more time than you think you need.' : acc.ratio < 0.85 ? 'You are faster than you guess.' : 'Your estimates are good.') + '</div>';
    return s + '</div>';
  }
  function quarterRange(day) { const y = +day.slice(0, 4), q = Math.floor((+day.slice(5, 7) - 1) / 3); return [y + '-' + pad(q * 3 + 1) + '-01', localDay(new Date(y, q * 3 + 3, 0)), q + 1]; }
  function activeThisQuarter() {
    const qr = quarterRange(S.today);
    return goalProjects().filter(p => { const g = goal(p.id); return !g.completed && !g.paused && (!g.startDay || g.startDay <= qr[1]) && (!g.deadline || g.deadline >= qr[0]); });
  }
  function unitLabel(g) { return g.measure.type === 'hours' ? 'h' : g.measure.type === 'count' ? (g.measure.unit || 'done') : 'tasks'; }
  function fmtVal(g, v) { return g.measure.type === 'hours' ? (Math.round(v * 10) / 10) : Math.round(v * 10) / 10; }

  // Days on which real work was recorded for a goal (time tracked, a task finished, or a count logged).
  function activeDays(pid) {
    const g = goal(pid), s = {};
    (S.leaves[pid] || []).forEach(t => {
      const o = t.timeSpentOnDay || {}; Object.keys(o).forEach(d => { if (o[d] > 0) s[d] = 1; });
      if (t.isDone && t.doneOn) s[logicalDay(t.doneOn)] = 1;
    });
    Object.keys(g.log).forEach(d => { if (+g.log[d] > 0) s[d] = 1; });
    return s;
  }
  // Recent-weighted daily pace: weights the last 14 days 65% and the prior window 35% (equals flat average when steady).
  function recentRate(pid, win) {
    if (win > 14) {
      const r14 = valueIn(pid, addDays(S.today, -13), S.today) / 14;
      const rPrev = valueIn(pid, addDays(S.today, -(win - 1)), addDays(S.today, -14)) / (win - 14);
      return { rate: 0.65 * r14 + 0.35 * rPrev, rate14: r14, ratePrev: rPrev, weighted: true };
    }
    const r = valueIn(pid, addDays(S.today, -(win - 1)), S.today) / win;
    return { rate: r, rate14: r, ratePrev: r, weighted: false };
  }
  // Honest forecast: uses recent-weighted real work in the last 4 weeks, not the plan.
  function forecast(pid, g, value, total, need, daysLeft) {
    if (g.completed || g.paused || !g.deadline || !(total > 0) || value >= total) return null;
    const days = Object.keys(activeDays(pid)).filter(d => d <= S.today).sort();
    const first = g.startDay && g.startDay <= S.today ? g.startDay : days[0];
    const rawHist = first ? diffDays(first, S.today) + 1 : 0;
    const hist = Math.max(0, rawHist - totalPausedDays(g));
    const f = { v: 'early', hist: hist, idle: days.length ? diffDays(days[days.length - 1], S.today) : null, perWeek: 0, need: need, projDay: null, late: null, projPct: null, win: 0, weighted: false, recent14Week: null };
    if (daysLeft < 0) { f.v = 'no'; f.over = true; return f; }
    if (hist < 7 || (g.measure.type === 'tasks' && value < 2)) return f;
    f.win = Math.min(28, hist);
    const rr = recentRate(pid, f.win);
    const rate = rr.rate;
    f.rate = rate; f.rate14 = rr.rate14; f.ratePrev = rr.ratePrev; f.weighted = rr.weighted;
    f.perWeek = rate * 7;
    if (rr.weighted) f.recent14Week = rr.rate14 * 7;
    f.projPct = clamp(Math.round((value + rate * daysLeft) / total * 100), 0, 100);
    if (rate <= 0) { f.v = 'no'; return f; }
    const dn = Math.ceil((total - value) / rate);
    if (dn > 3650) { f.v = 'no'; f.far = true; return f; }
    f.projDay = addDays(S.today, dn); f.late = diffDays(g.deadline, f.projDay);
    f.v = f.late <= 0 ? 'yes' : (need && f.perWeek >= need * 0.75) ? 'risk' : 'no';
    return f;
  }
  function todayImpactPreview() {
    const todayOpen = S.units.filter(u => u.day === S.today && u.open && !u.arch && u.pid);
    if (!todayOpen.length) return [];
    const out = [];
    goalProjects().forEach(p => {
      const g = goal(p.id);
      if (g.completed || g.paused || !g.deadline) return;
      const mine = todayOpen.filter(u => u.pid === p.id);
      if (!mine.length) return;
      let delta = 0;
      if (g.measure.type === 'hours') delta = mine.reduce((a, u) => a + (u.min || 0), 0) / 60;
      else if (g.measure.type === 'tasks') delta = mine.reduce((a, u) => a + (u.kind === 'parent' ? u.subs.filter(s => !s.isDone).length : (isRepeat(u.t) ? 0 : 1)), 0);
      if (!(delta > 0)) return;
      const st = status(p.id);
      if (!st.total || st.value >= st.total) return;
      const newVal = st.value + delta;
      if (newVal >= st.total) {
        out.push({ pid: p.id, title: p.title, color: colorOf(p.id), reachesTarget: true, daysGained: 0 });
        return;
      }
      const f = st.fc;
      if (!f || f.over || f.v === 'early' || !f.projDay || !(f.rate > 0)) return;
      const newRate = f.weighted ? (0.65 * (f.rate14 + delta / 14) + 0.35 * f.ratePrev) : (f.rate + delta / Math.max(1, f.win));
      if (!(newRate > 0)) return;
      const newDn = Math.ceil((st.total - newVal) / newRate);
      if (newDn > 3650) return;
      const newProjDay = addDays(S.today, newDn);
      const gained = diffDays(newProjDay, f.projDay);
      const newLate = diffDays(g.deadline, newProjDay);
      const improvedVerdict = f.v !== 'yes' && newLate <= 0;
      if (gained >= 1 || improvedVerdict) {
        out.push({ pid: p.id, title: p.title, color: colorOf(p.id), reachesTarget: false, daysGained: Math.max(0, gained), oldProjDay: f.projDay, newProjDay: newProjDay, improvedVerdict: improvedVerdict });
      }
    });
    return out.sort((a, b) => (b.reachesTarget - a.reachesTarget) || (b.improvedVerdict - a.improvedVerdict) || (b.daysGained - a.daysGained));
  }
  function streak() {
    const s = {}; goalProjects().forEach(p => Object.assign(s, activeDays(p.id)));
    const sh = S.set.shieldDays || {};
    const ym = S.today.slice(0, 7);
    const maxM = S.set.streakShieldsPerMonth != null ? S.set.streakShieldsPerMonth : 2;
    const shieldsUsed = Object.keys(sh).filter(d => d.slice(0, 7) === ym && sh[d]).length;
    const shieldsLeft = Math.max(0, maxM - shieldsUsed);
    const days = Object.keys(s).filter(d => d <= S.today).sort();
    if (!days.length) return { n: 0, idle: null, today: false, shieldsUsed, shieldsLeft, shielded: 0 };
    let d = (s[S.today] || sh[S.today]) ? S.today : addDays(S.today, -1), n = 0, shielded = 0, guard = 0;
    while ((s[d] || sh[d]) && guard < 1500) {
      if (s[d]) n++; else shielded++;
      d = addDays(d, -1); guard++;
    }
    return { n: n, idle: diffDays(days[days.length - 1], S.today), today: !!s[S.today], shieldedToday: !!sh[S.today], shielded, shieldsUsed, shieldsLeft };
  }

  const CATS = ['Study', 'Career', 'Health', 'Money', 'Personal'];
  const PRI = { 1: 'High', 2: 'Medium', 3: 'Low' };
  const TEMPLATES = {
    lang: { label: 'Learn a language', hint: 'Hours + skill balance (Speaking, Listening…)', icon: 'sparkles', title: 'Reach B2 level in Spanish', type: 'hours', mode: 'lang', category: 'Study', priority: 1 },
    job: { label: 'Get a job', hint: 'Applications funnel + 7-day follow-ups', icon: 'target', title: 'Get a second job', type: 'count', unit: 'applications', mode: 'job', category: 'Career', priority: 1 },
    exam: { label: 'Pass exams', hint: 'Mock scores + spaced revision schedule', icon: 'trophy', title: 'Pass my exams with a 10', type: 'tasks', mode: 'exam', category: 'Study', priority: 1 },
    fit: { label: 'Build a habit', hint: 'Count sessions, for example workouts', icon: 'repeat', title: 'Work out regularly', type: 'count', unit: 'workouts', mode: '', category: 'Health', priority: 2 }
  };
  function allCats() { const s = {}; CATS.forEach(c => { s[c] = 1; }); goalProjects().forEach(p => { const c = goal(p.id).category; if (c) s[c] = 1; }); return Object.keys(s); }
  function metaChips(g) {
    return '<span class="pri p' + g.priority + '">' + PRI[g.priority] + ' priority</span>' + (g.category ? '<span class="cat">' + h(g.category) + '</span>' : '');
  }
  // What was really done in each of the last 8 weeks.
  function histHtml(pid, st) {
    const g = st.g; if (g.completed) return '';
    const ws = wkStart(S.today), vals = [];
    for (let i = 7; i >= 0; i--) { const a = addDays(ws, -7 * i); vals.push(valueIn(pid, a, addDays(a, 6))); }
    const tgt = st.weekTarget || (st.need != null ? st.need : 0), max = Math.max(tgt, Math.max.apply(null, vals), 0.0001);
    if (!vals.some(v => v > 0) && !tgt) return '';
    const r = x => Math.round(x * 10) / 10;
    return '<div class="hist" role="img" aria-label="Work done in each of the last 8 weeks"><div class="hist-bars">' + vals.map((v, i) =>
      '<div class="hb' + (i === 7 ? ' cur' : '') + (tgt && v >= tgt ? ' hit' : '') + '" title="' + (i === 7 ? 'This week' : (7 - i) + ' week' + (i === 6 ? '' : 's') + ' ago') + ': ' + r(v) + ' ' + h(unitLabel(g)) + '"><i style="height:' + Math.max(v > 0 ? 8 : 3, Math.round(v / max * 100)) + '%"></i></div>').join('') +
      (tgt ? '<div class="hist-t" style="bottom:' + Math.round(tgt / max * 100) + '%"></div>' : '') + '</div>' +
      '<div class="small muted">Last 8 weeks' + (tgt ? ' · line = ' + r(tgt) + ' ' + h(unitLabel(g)) + ' needed per week' : '') + '</div></div>';
  }
  function templatesHtml() {
    return '<div class="tpl-grid">' + Object.keys(TEMPLATES).map(k => { const t = TEMPLATES[k]; return '<button class="tpl" data-act="tpl" data-t="' + k + '">' + ic(t.icon) + '<b>' + h(t.label) + '</b><span class="small muted">' + h(t.hint) + '</span></button>'; }).join('') +
      '<button class="tpl" data-act="ai-goal">' + ic('sparkles') + '<b>Plan it with an AI</b><span class="small muted">Answer a few questions, get a full plan</span></button></div>';
  }

  function status(pid) {
    const g = goal(pid), type = g.measure.type;
    const leaves = (S.leaves[pid] || []).filter(t => !isRepeat(t));
    const units = S.unitsBy[pid] || [], openU = units.filter(u => u.open && !u.arch);
    let value, total;
    if (type === 'hours') { value = (S.leaves[pid] || []).reduce((a, t) => a + (t.timeSpent || 0), 0) / 3600000; total = +g.measure.total || 0; }
    else if (type === 'count') { value = Object.keys(g.log).reduce((a, d) => a + (+g.log[d] || 0), 0); total = +g.measure.total || 0; }
    else { value = leaves.filter(t => t.isDone).length; total = leaves.length; }
    const pct = total > 0 ? clamp(Math.round(value / total * 100), 0, 100) : 0;
    const paceReasons = [], tidyReasons = [];
    const od = openU.filter(u => u.day && u.day < S.today);
    if (od.length) tidyReasons.push(od.length + ' overdue task' + (od.length > 1 ? 's' : ''));
    g.milestones.forEach(m => {
      if (!m.date || m.date >= S.today || m.done) return;
      const n = openU.filter(u => msOf(g, u.t) === m.id).length;
      if (n) paceReasons.push('Milestone "' + m.title + '" passed with ' + n + ' open');
    });
    let expected = null, gap = 0, need = null, daysLeft = null;
    if (g.deadline) {
      daysLeft = diffDays(S.today, g.deadline);
      if (daysLeft < 0 && !g.completed) paceReasons.push('Deadline passed');
      if (g.startDay && g.deadline > g.startDay && total > 0) {
        const pd = totalPausedDays(g);
        const span = Math.max(1, diffDays(g.startDay, g.deadline) - pd);
        const elap = Math.max(0, diffDays(g.startDay, S.today) - pd);
        expected = Math.round(clamp(elap / span, 0, 1) * 100);
        gap = expected - pct;
        if (gap > 10 && daysLeft >= 0) paceReasons.push(gap + '% behind pace');
      }
      if (total > 0 && daysLeft >= 0 && value < total) need = (total - value) / Math.max(1, daysLeft + 1) * 7;
    }
    const reasons = paceReasons.concat(tidyReasons);
    const wr = weekRange(S.today);
    const upcoming = openU.filter(u => u.day && u.day >= S.today).sort((x, y) => x.day < y.day ? -1 : x.day > y.day ? 1 : 0);
    const nextReady = upcoming.find(u => !isBlocked(pid, u.id)) || upcoming[0] || null;
    const stalled = !g.completed && !upcoming.some(u => u.day <= addDays(S.today, 7));
    const fc = forecast(pid, g, value, total, need, daysLeft);
    const needsPlan = !g.deadline || (type === 'tasks' && !openU.length && pct < 100) || (type !== 'tasks' && !total);
    let state;
    if (g.completed) state = 'done';
    else if (g.paused) state = 'paused';
    else if (paceReasons.length || (fc && fc.v === 'no')) state = 'behind';
    else if (needsPlan) state = 'none';
    else if (tidyReasons.length) state = 'tidy';
    else state = 'ok';
    return { g, value, total, pct, reasons, paceReasons, tidyReasons, overdueCount: od.length, expected, gap, need, daysLeft, state, stalled, fc, next: nextReady,
      weekVal: valueIn(pid, wr[0], wr[1]), weekTarget: +g.measure.weekly || 0, openCount: openU.length,
      backlog: openU.filter(u => !u.day), reached: total > 0 && value >= total };
  }
