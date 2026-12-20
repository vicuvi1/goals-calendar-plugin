  // ---------- rendering ----------
  const view = document.getElementById('view');
  const modalRoot = document.getElementById('modal-root');
  function render() {
    document.querySelectorAll('.tab').forEach(b => { const on = b.dataset.tab === S.tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    view.className = 'v-' + S.tab;
    applyAppearance();
    if (S.loading) { view.innerHTML = '<div class="state muted">Loading…</div>'; return; }
    if (S.error) { view.innerHTML = '<div class="state error" role="alert">' + h(S.error) + '<div class="btns" style="justify-content:center"><button class="btn-primary" data-act="retry">Try again</button></div></div>'; return; }
    const y = window.scrollY || 0;
    if (S.tab === 'today') renderToday();
    else if (S.tab === 'goals') { S.openGoalId && projectById(S.openGoalId) ? renderDetail() : (S.openGoalId = null, renderGoals()); }
    else if (S.tab === 'calendar') renderCalendar();
    else if (S.tab === 'review') renderReview();
    else if (S.tab === 'year') renderYear();
    else if (S.tab === 'guide') renderGuide();
    else renderSettings();
    try { window.scrollTo(0, y); } catch (e) { /* ignore */ }
  }
  function badge(st) {
    if (st.state === 'done') return '<span class="badge done">✓ Achieved</span>';
    if (st.state === 'paused') return '<span class="badge none">Parked</span>';
    if (st.state === 'behind') return '<span class="badge behind">Behind</span>';
    if (st.state === 'tidy') return '<span class="badge tidy">Overdue</span>';
    if (st.state === 'none') return '<span class="badge none">Needs a plan</span>';
    return '<span class="badge ok">On track</span>';
  }
  function daysLeftText(g) {
    if (!g.deadline) return '<span class="muted">No deadline yet</span>';
    const n = diffDays(S.today, g.deadline), f = fmtDay(g.deadline, { month: 'short', day: 'numeric', year: 'numeric' });
    if (g.completed) return h(f);
    if (n < 0) return '<span class="danger">' + (-n) + ' day' + (n === -1 ? '' : 's') + ' past the deadline</span>';
    if (n === 0) return '<span class="danger">Due today</span>';
    return n + ' day' + (n === 1 ? '' : 's') + ' left · ' + h(f);
  }
  function progressBlock(pid, st) {
    const g = st.g, ul = unitLabel(g);
    let s = '<div class="bar" style="--gc:' + h(colorOf(pid)) + '" role="img" aria-label="' + st.pct + ' percent done' + (st.expected != null ? ', expected ' + st.expected + ' percent by today' : '') + '"><div class="fill" style="width:' + st.pct + '%"></div>' +
      (st.expected != null && !g.completed ? '<div class="exp" style="left:calc(' + st.expected + '% - 1px)" title="Where you should be today"></div>' : '') + '</div>' +
      '<div class="small muted">' + fmtVal(g, st.value) + ' / ' + (st.total ? fmtVal(g, st.total) : '?') + ' ' + h(ul) + ' · ' + st.pct + '%' +
      (st.expected != null && !g.completed ? ' · should be at ' + st.expected + '% today' : '') + '</div>';
    if (st.weekTarget > 0 && !g.completed) {
      const wp = clamp(Math.round(st.weekVal / st.weekTarget * 100), 0, 100);
      s += '<div class="bar thin" style="--gc:' + h(colorOf(pid)) + '"><div class="fill" style="width:' + wp + '%"></div></div>' +
        '<div class="small muted">This week: ' + fmtVal(g, st.weekVal) + ' / ' + fmtVal(g, st.weekTarget) + ' ' + h(ul) + (st.weekVal >= st.weekTarget ? ' ✓' : '') + '</div>';
    }
    if (st.need != null && !g.completed && (!st.fc || st.fc.v === 'early') && (st.gap > 10 || !st.weekTarget)) s += '<div class="small muted">To finish on time: about ' + (Math.round(st.need * 10) / 10) + ' ' + h(ul) + ' per week</div>';
    return s + fcBox(st, pid);
  }
  const FC_LABEL = { yes: 'On course', risk: 'At risk', no: 'Off course', early: 'Too early to tell' };
  function fcText(st) {
    const f = st.fc, ul = h(unitLabel(st.g)), r = x => Math.round(x * 10) / 10, pl = n => n + ' day' + (n === 1 ? '' : 's');
    if (f.over) return 'The deadline has passed and the target is not reached. Set a new deadline or change the target.';
    if (f.v === 'early') return 'A forecast needs 7 days of history' + (st.g.measure.type === 'tasks' ? ' and 2 finished tasks' : '') + '; you have ' + f.hist + ' day' + (f.hist === 1 ? '' : 's') + ' so far. Keep recording your work' + (f.need ? ' and aim for <b>' + r(f.need) + ' ' + ul + ' per week</b>' : '') + '.';
    const needTxt = 'You need <b>' + r(f.need) + ' ' + ul + ' per week</b> from now on.';
    if (!f.projDay) return (f.far ? 'At your real pace this would take more than 10 years. ' : 'Nothing recorded in the last ' + pl(f.win) + '. At this pace you will not reach it. ') + needTxt;
    const d = h(fmtDay(f.projDay, { month: 'short', day: 'numeric', year: 'numeric' }));
    const recentNote = f.weighted && f.recent14Week != null && f.perWeek > 0 && Math.abs(f.recent14Week - f.perWeek) / f.perWeek > 0.15 ? ' (last 2 weeks: <b>' + r(f.recent14Week) + ' ' + ul + '/wk</b>)' : '';
    const pace = 'Your real pace (last ' + pl(f.win) + '): <b>' + r(f.perWeek) + ' ' + ul + ' per week</b>' + recentNote + '. ';
    if (f.v === 'yes') return 'At your real pace you finish around <b>' + d + '</b>' + (f.late < 0 ? ', ' + pl(-f.late) + ' early' : ', right on the deadline') + '. ' + pace + 'Keep at least <b>' + r(f.need) + '</b> per week.';
    return 'At your real pace you finish around <b>' + d + '</b>, <b>' + pl(f.late) + ' late</b>. On deadline day you would be at ' + f.projPct + '%. ' + pace + needTxt;
  }
  function fcBox(st, pid) {
    if (!st.fc) return '';
    const fix = pid && (st.fc.v === 'no' || st.fc.v === 'risk') ? '<div class="btns" style="margin-top:8px"><button class="btn-primary" data-act="recover" data-id="' + h(pid) + '">' + ic('sparkles') + ' Get back on course</button></div>' : '';
    return '<div class="fc ' + st.fc.v + '"><div class="fc-h">' + ic(st.fc.v === 'yes' ? 'check' : st.fc.v === 'early' ? 'clock' : 'alert') + ' Forecast (estimate): ' + FC_LABEL[st.fc.v] + '</div><div>' + fcText(st) + '</div>' + fix + '</div>';
  }
  function nextLine(pid, st) {
    if (st.g.completed) return '';
    if (st.reached) return '<div class="hint">Target reached. Add next steps or mark the goal as achieved.</div>';
    let s = '';
    if (st.next) s += '<div class="next">Next: <b>' + h(st.next.t.title) + '</b> · ' + h(st.next.day === S.today ? 'today' : fmtDay(st.next.day)) + '</div>';
    if (st.stalled) s += '<div class="hint">' + ic('alert') + ' Nothing planned in the next 7 days. <button class="btn-text" data-act="next-step" data-id="' + h(pid) + '">Schedule next step</button></div>';
    return s;
  }
  function countBtns(pid, g) {
    if (g.measure.type !== 'count' || g.completed) return '';
    return '<button class="btn-primary ib" data-act="log" data-id="' + h(pid) + '" data-n="1" aria-label="Add one ' + h(unitLabel(g)) + '">+1 ' + h(unitLabel(g)) + '</button>' +
      ((+g.log[S.today] || 0) > 0 ? '<button class="btn-text ib" data-act="log" data-id="' + h(pid) + '" data-n="-1" aria-label="Remove one">−1</button><span class="small muted">' + (+g.log[S.today]) + ' today</span>' : '');
  }

  // Short forecast for cards: one or two plain sentences. The full text stays on the goal page.
  function fcShort(st) {
    const f = st.fc, ul = h(unitLabel(st.g)), r = x => Math.round(x * 10) / 10, pl = n => n + ' day' + (n === 1 ? '' : 's');
    if (f.over) return 'The deadline has passed. Set a new date or change the target.';
    if (f.v === 'early') return 'Not enough history yet.' + (f.need ? ' Aim for <b>' + r(f.need) + ' ' + ul + ' a week</b>.' : ' Keep recording your work.');
    const need = 'You need <b>' + r(f.need) + ' ' + ul + ' a week</b>';
    if (!f.projDay) return (f.far ? 'Far too slow at this pace. ' : 'Nothing recorded lately. ') + need + '.';
    const d = h(fmtDay(f.projDay, { month: 'short', day: 'numeric', year: 'numeric' }));
    if (f.v === 'yes') return 'You finish around <b>' + d + '</b>' + (f.late < 0 ? ', ' + pl(-f.late) + ' early' : '') + '. Keep <b>' + r(f.need) + ' ' + ul + ' a week</b>.';
    return 'You finish around <b>' + d + '</b>, <b>' + pl(f.late) + ' late</b>. ' + need + ', now ' + r(f.perWeek) + '.';
  }
  function fcMini(st, pid) {
    if (!st.fc) return '';
    const fix = pid && (st.fc.v === 'no' || st.fc.v === 'risk') ? '<button class="btn-text fc-fix" data-act="recover" data-id="' + h(pid) + '">' + ic('sparkles') + ' Get back on course</button>' : '';
    return '<div class="fc fc-s ' + st.fc.v + '"><div class="fc-m"><div class="fc-h">' + ic(st.fc.v === 'yes' ? 'check' : st.fc.v === 'early' ? 'clock' : 'alert') + ' Forecast: ' + FC_LABEL[st.fc.v] + '</div><div>' + fcShort(st) + '</div></div>' + fix + '</div>';
  }

  function renderGoals() {
    const ps = goalProjects();
    if (!ps.length) { view.innerHTML = '<div class="welcome"><div class="eyebrow">Start here</div><h1>What do you want to achieve?</h1><p class="muted">Pick a starting point. You set the deadline and the target, and the app tells you honestly if you are on course.</p>' + templatesHtml() + '<div class="btns" style="justify-content:center"><button class="btn-primary" data-act="blueprints">' + ic('sparkles') + ' Full starter blueprints</button><button class="btn-text" data-act="new-goal">' + ic('plus') + ' Start from an empty goal</button><button class="btn-text" data-act="go-tab" data-t="guide">Read the short guide first</button></div></div>' + archivedHtml(); return; }
    const all = ps.map(p => ({ p, st: status(p.id) }));
    const cats = all.map(x => x.st.g.category).filter((c, i, arr) => c && arr.indexOf(c) === i);
    if (S.catFilter && cats.indexOf(S.catFilter) < 0) S.catFilter = '';
    const rows = all.filter(x => !S.catFilter || x.st.g.category === S.catFilter);
    const rank = { behind: 0, tidy: 1, none: 2, ok: 3, paused: 4, done: 5 }, dl = x => x.st.g.deadline || '9999';
    const byAtt = (a, b) => rank[a.st.state] - rank[b.st.state] || a.st.g.priority - b.st.g.priority || (dl(a) < dl(b) ? -1 : 1);
    rows.sort(S.goalSort === 'priority' ? (a, b) => (a.st.g.completed - b.st.g.completed) || a.st.g.priority - b.st.g.priority || byAtt(a, b)
      : S.goalSort === 'deadline' ? (a, b) => (a.st.g.completed - b.st.g.completed) || (dl(a) < dl(b) ? -1 : dl(a) > dl(b) ? 1 : 0) : byAtt);
    const act = all.filter(x => !x.st.g.completed && !x.st.g.paused), cnt = v => act.filter(x => x.st.fc && x.st.fc.v === v).length;
    const tile = (num, label, cls) => '<div class="tile ' + cls + (num ? '' : ' zero') + '"><div class="tile-n">' + num + '</div><div class="small muted">' + label + '</div></div>';
    const q = activeThisQuarter(), qr = quarterRange(S.today);
    view.innerHTML = '<div class="pg-h"><div class="pg-t"><h2>Goals</h2><div class="small muted">Quarter ' + qr[2] + ': ' + q.length + ' active goal' + (q.length === 1 ? '' : 's') + '</div></div>' +
        '<div class="tiles">' + tile(act.length, 'active', '') + tile(cnt('yes'), 'on course', 'yes') + tile(cnt('risk'), 'at risk', 'risk') + tile(cnt('no'), 'off course', 'no') +
        tile(act.filter(x => !x.st.fc || x.st.fc.v === 'early').length, 'no forecast yet', '') + '</div>' +
        '<span class="spacer"></span><button class="btn-text" data-act="plan-all">' + ic('calendar') + ' Plan my week</button><button class="btn-text" data-act="blueprints">' + ic('book') + ' Blueprints</button><button class="btn-text" data-act="ai-chat">' + ic('sparkles') + ' AI Coach</button><button class="btn-text" data-act="ai-goal">' + ic('sparkles') + ' Plan a goal with AI</button><button class="btn-primary" data-act="new-goal">' + ic('plus') + ' New goal</button></div>' +
      (q.length > 3 ? '<div class="card qf alert-card">' + ic('target') + ' <b>' + q.length + ' goals are active this quarter.</b> <span class="danger">That is more than three. Park the ones that can wait, so the others really get done.</span></div>' : '') +
      '<div class="row gl-bar">' + (cats.length ? '<div class="chips"><button class="chipf' + (!S.catFilter ? ' on' : '') + '" data-act="cat-filter" data-c="">All</button>' + cats.map(c => '<button class="chipf' + (S.catFilter === c ? ' on' : '') + '" data-act="cat-filter" data-c="' + h(c) + '">' + h(c) + ' <span class="muted">' + all.filter(x => x.st.g.category === c).length + '</span></button>').join('') + '</div>' : '') +
        '<span class="spacer"></span><button class="chipf' + (S.set.goalsCompact ? ' on' : '') + '" data-act="goals-compact" title="Show tighter cards with the 4 essentials">Compact</button><label class="small muted row" style="gap:8px">Sort by<select id="goal-sort"><option value="attention"' + (S.goalSort === 'attention' ? ' selected' : '') + '>Needs attention first</option><option value="priority"' + (S.goalSort === 'priority' ? ' selected' : '') + '>Priority</option><option value="deadline"' + (S.goalSort === 'deadline' ? ' selected' : '') + '>Deadline</option></select></label></div>' +
      '<div class="goals-grid' + (S.set.goalsCompact ? ' compact' : '') + '">' + rows.map(x => {
        const p = x.p, st = x.st, g = st.g, ul = h(unitLabel(g)), col = h(colorOf(p.id));
        const wp = st.weekTarget > 0 ? clamp(Math.round(st.weekVal / st.weekTarget * 100), 0, 100) : 0;
        return '<div class="card goal-card' + (g.paused ? ' parked' : '') + '" role="button" tabindex="0" style="--gc:' + col + '" data-act="open-goal" data-id="' + h(p.id) + '">' +
          '<div class="gc-head">' + ring(st.pct, colorOf(p.id), 60) + '<div class="gc-t"><h3>' + (g.icon ? '<span class="g-ic">' + h(g.icon) + '</span> ' : '') + h(p.title) + '</h3>' + (g.why ? '<div class="small muted gc-why">' + h(g.why) + '</div>' : '') + '</div>' + badge(st) + '</div>' +
          '<div class="meta">' + metaChips(g) + '<span class="spacer"></span><span class="small muted gc-days">' + daysLeftText(g) + '</span></div>' +
          '<div class="bar" role="img" aria-label="' + st.pct + ' percent done' + (st.expected != null ? ', expected ' + st.expected + ' percent by today' : '') + '"><div class="fill" style="width:' + st.pct + '%"></div>' +
            (st.expected != null && !g.completed ? '<div class="exp" style="left:calc(' + st.expected + '% - 1px)" title="Where you should be today"></div>' : '') + '</div>' +
          '<div class="gc-stats"><div><b>' + fmtVal(g, st.value) + ' / ' + (st.total ? fmtVal(g, st.total) : '?') + ' ' + ul + '</b><span class="small muted gc-x">' + (st.expected != null && !g.completed ? 'should be at ' + st.expected + '% today' : 'done so far') + '</span></div>' +
            (st.weekTarget > 0 && !g.completed ? '<div><b' + (st.weekVal >= st.weekTarget ? ' class="ms-done-on"' : '') + '>' + fmtVal(g, st.weekVal) + ' / ' + fmtVal(g, st.weekTarget) + ' ' + ul + (st.weekVal >= st.weekTarget ? ' ✓' : '') + '</b><span class="small muted">this week</span><div class="bar thin"><div class="fill" style="width:' + wp + '%"></div></div></div>' : '') + '</div>' +
          (st.need != null && !g.completed && !st.fc ? '<div class="small muted gc-x">To finish on time: about ' + (Math.round(st.need * 10) / 10) + ' ' + ul + ' per week</div>' : '') +
          (g.completed ? '' : fcMini(st, p.id)) + histHtml(p.id, st) +
          (st.reasons.length && !g.completed ? '<div class="reasons' + (st.state === 'tidy' ? ' tidy' : '') + '">' + ic('alert') + ' ' + st.reasons.map(h).join(' · ') + '</div>' : '') +
          '<div class="gc-foot">' + nextLine(p.id, st) +
          (g.measure.type === 'count' && !g.completed ? '<div class="btns">' + countBtns(p.id, g) + '</div>' : '') +
          '<div class="gd-acts">' + (g.completed ? '<button class="btn-text" data-act="toggle-complete" data-id="' + h(p.id) + '">Reopen goal</button>' : '<button class="btn-text gd-done" data-act="goal-done" data-id="' + h(p.id) + '">' + ic('trophy') + ' Goal completed</button>') +
          '<button class="btn-text" data-act="open-goal" data-id="' + h(p.id) + '">' + ic('calendar') + ' Open the plan</button>' + (!g.completed ? '<span class="spacer"></span><button class="btn-text" data-act="goal-menu" data-id="' + h(p.id) + '">More…</button>' : '') + '</div></div></div>';
      }).join('') + '</div>' + archivedHtml();
  }
  function archivedHtml() {
    const ar = archivedProjects(); if (!ar.length) return '';
    return '<details class="card section arch"><summary>' + ic('inbox') + ' Archived goals (' + ar.length + ')</summary>' + ar.map(p => { const g = goal(p.id); return '<div class="row" style="padding:6px 0"><span class="dot" style="background:' + h(colorOf(p.id)) + '"></span><span class="spacer">' + h(p.title) + (g.completed ? ' <span class="small muted">· achieved</span>' : '') + (g.deadline ? ' <span class="small muted">· deadline ' + h(fmtDay(g.deadline, { month: 'short', day: 'numeric', year: 'numeric' })) + '</span>' : '') + '</span><button class="btn-text" data-act="unarchive-goal" data-id="' + h(p.id) + '">Bring back</button></div>'; }).join('') + '</details>';
  }

  function unitRow(u, g, opts) {
    opts = opts || {};
    const t = u.t, ro = u.arch;
    const late = u.day && g && g.deadline && u.day > g.deadline;
    const overdue = u.open && u.day && u.day < S.today;
    const openSubs = u.kind === 'parent' ? u.subs.filter(s => !s.isDone) : [];
    const parentName = t.parentId && S.idx[t.parentId] ? '<span class="muted small">' + h(S.idx[t.parentId].title) + ' › </span>' : '';
    const bid = u.open && u.pid && g ? blockerOf(g, u.id) : '';
    const blocker = bid && S.idx[bid] && !S.idx[bid].isDone ? S.idx[bid] : null;
    const en = u.open && u.pid ? energyOf(u.pid, u.id) : '';
    const stuckN = u.open ? postponeCount(u.id) : 0;
    let s = '<div class="task' + (t.isDone ? ' done' : '') + '">' +
      '<input type="checkbox" data-done="' + h(t.id) + '"' + (t.isDone ? ' checked' : '') + (ro || openSubs.length ? ' disabled' : '') + ' aria-label="Done: ' + h(t.title) + '"' + (openSubs.length ? ' title="Finish its subtasks first"' : '') + ' />' +
      '<span class="t">' + parentName + h(t.title) +
        (u.kind === 'parent' ? ' <span class="muted small">(' + (u.subs.length - openSubs.length) + '/' + u.subs.length + ')</span>' : '') +
        (u.open && u.min ? ' <span class="muted small">· ' + fmtMin(u.min) + ' left</span>' : '') +
        (isRepeat(t) ? ' <span class="muted small" title="Repeating task">' + ic('repeat') + '</span>' : '') +
        (en === 'high' ? '<span class="en-tag high">Deep focus</span>' : en === 'low' ? '<span class="en-tag low">Low energy</span>' : '') +
        (blocker ? '<span class="dep-tag" title="Finish prerequisite first">' + ic('lock') + ' waiting on ' + h(blocker.title) + '</span>' : '') +
        (stuckN >= 3 ? '<button type="button" class="stuck-tag" data-act="unstick" data-id="' + h(u.id) + '" title="Moved forward ' + stuckN + ' times — click to unstick">pushed ' + stuckN + '× · Unstick</button>' : '') +
        (overdue ? ' <span class="danger small">overdue</span>' : '') +
        (late && u.open ? ' <span class="warn">' + ic('alert') + ' after deadline</span>' : '') + '</span>';
    if (opts.today) {
      if (u.open && !ro) s += '<button class="btn-text ib" data-act="focus" data-id="' + h(u.id) + '" aria-label="Focus on ' + h(t.title) + '" title="Focus on ONE thing">' + ic('target') + '</button>';
      if (u.open && !ro && API.startTracking) s += '<button class="btn-text ib" data-act="track" data-id="' + h(openSubs[0] ? openSubs[0].id : t.id) + '" aria-label="Start timer for ' + h(t.title) + '">' + ic('play') + '</button>';
      if (u.open && !ro && !u.timed) s += (opts.overdue ? '<button class="btn-primary ib" data-act="mv" data-id="' + h(u.id) + '" data-day="' + S.today + '">Today</button>' : '') +
        '<button class="btn-text ib" data-act="mv" data-id="' + h(u.id) + '" data-day="' + addDays(S.today, 1) + '">Tomorrow</button>' +
        '<button class="btn-text ib" data-act="move" data-id="' + h(u.id) + '" aria-label="Pick another day or log time" title="Pick another day or log time">' + ic('calendar') + '</button>';
    } else if (!opts.plain) {
      if (u.open && !ro && API.startTracking) s += '<button class="btn-text ib" data-act="track" data-id="' + h(openSubs[0] ? openSubs[0].id : t.id) + '" aria-label="Start timer for ' + h(t.title) + '">' + ic('play') + '</button>';
      s += u.timed ? '<span class="small muted">' + h(fmtDay(u.day)) + ' (fixed time)</span>'
        : ro ? '<span class="small muted">' + (u.day ? h(fmtDay(u.day)) : '') + '</span>'
        : '<input type="date" data-sched="' + h(u.id) + '" value="' + h(t.dueDay || '') + '" aria-label="Day for ' + h(t.title) + '" />';
      if (g && g.milestones.length && !ro) s += '<select data-ms="' + h(t.id) + '" aria-label="Milestone for ' + h(t.title) + '"><option value="">no milestone</option>' +
        g.milestones.map(m => '<option value="' + h(m.id) + '"' + (g.taskMs[t.id] === m.id ? ' selected' : '') + '>' + h(m.title) + '</option>').join('') + '</select>';
    }
    s += '</div>';
    if (u.kind === 'parent' && u.open) s += openSubs.map(x => '<div class="task sub"><input type="checkbox" data-done="' + h(x.id) + '"' + (ro ? ' disabled' : '') + ' aria-label="Done: ' + h(x.title) + '" /><span class="t">' + h(x.title) + (remMin(x) ? ' <span class="muted small">· ' + fmtMin(remMin(x)) + '</span>' : '') + '</span></div>').join('');
    return s;
  }
  function byDayThenCreated(a, b) { const x = a.day || '9999', y = b.day || '9999'; return x < y ? -1 : x > y ? 1 : (a.t.created || 0) - (b.t.created || 0); }

  function roadHtml(pid, st) {
    const g = st.g, ms = g.milestones.filter(m => m.date).sort((a, b) => a.date < b.date ? -1 : 1);
    if (!g.deadline && !ms.length) return '';
    const when = d => { const n = diffDays(S.today, d); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? 'in ' + n + ' days' : (-n) + ' day' + (n === -1 ? '' : 's') + ' ago'; };
    const nextId = (ms.find(m => !m.done && m.date >= S.today) || {}).id;
    let o = '<div class="road" style="--gc:' + h(colorOf(pid)) + '">';
    if (g.startDay) o += '<div class="road-s past"><b>Start</b><span class="muted">' + h(fmtDay(g.startDay)) + '</span></div>';
    ms.forEach(m => {
      o += '<div class="road-s' + (m.done ? ' done' : m.date < S.today ? ' past' : m.id === nextId ? ' next' : '') + '"><b title="' + h(m.title) + '">' + h(m.title) + '</b><span class="muted">' + h(fmtDay(m.date)) + ' · ' + (m.done ? 'reached' : when(m.date)) + '</span>' +
        '<button class="dl-ok" data-act="ms-done" data-pid="' + h(pid) + '" data-id="' + h(m.id) + '" title="' + (m.done ? 'Reached. Click to undo' : 'I reached this: tick it off') + '" aria-label="' + (m.done ? 'Reached: ' : 'Mark as reached: ') + h(m.title) + '">' + ic('check') + '</button></div>';
    });
    if (g.deadline) o += '<div class="road-s end' + (g.completed ? ' done' : '') + '"><b>' + ic('flag') + ' Deadline</b><span class="muted">' + h(fmtDay(g.deadline)) + ' · ' + (g.completed ? 'goal completed' : when(g.deadline)) + '</span></div>';
    return o + '</div>';
  }
  function summaryHtml(pid) {
    const p = projectById(pid), st = status(pid), g = st.g, ul = h(unitLabel(g)), dl = st.daysLeft, r1 = x => Math.round(x * 10) / 10;
    const days = g.completed ? '<div class="gh-days ok"><b>' + ic('trophy') + '</b><span>Goal completed' + (g.completedOn ? '<br>' + h(fmtDay(g.completedOn)) : '') + '</span></div>'
      : dl == null ? '<div class="gh-days"><b>?</b><span>no deadline yet<br>set one in Goal settings</span></div>'
        : '<div class="gh-days' + (dl < 0 ? ' late' : dl <= 7 ? ' soon' : '') + '"><b>' + Math.abs(dl) + '</b><span>day' + (Math.abs(dl) === 1 ? '' : 's') + (dl < 0 ? ' past the deadline' : ' left') + '<br>' + h(fmtDay(g.deadline, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })) + '</span></div>';
    const tile = (label, val, sub, cls) => '<div class="gh-tile' + (cls ? ' ' + cls : '') + '"><div class="small muted">' + label + '</div><div class="gh-v">' + val + '</div><div class="small muted">' + (sub || '&nbsp;') + '</div></div>';
    let tiles = tile('Done so far', fmtVal(g, st.value) + ' / ' + (st.total ? fmtVal(g, st.total) : '?') + ' ' + ul, st.pct + '% of the goal');
    if (!g.completed) {
      if (st.expected != null) tiles += tile('Should be at', st.expected + '%', st.gap > 0 ? st.gap + '% behind the pace' : 'you are on pace', st.gap > 10 ? 'bad' : st.gap <= 0 ? 'good' : '');
      if (st.weekTarget > 0) tiles += tile('This week', fmtVal(g, st.weekVal) + ' / ' + fmtVal(g, st.weekTarget) + ' ' + ul, st.weekVal >= st.weekTarget ? 'weekly target reached' : r1(st.weekTarget - st.weekVal) + ' ' + ul + ' to go', st.weekVal >= st.weekTarget ? 'good' : '');
      if (st.need != null) tiles += tile('Needed from now', r1(st.need) + ' ' + ul, 'per week to finish on time');
      tiles += tile('Open tasks', String(st.openCount), st.backlog.length ? st.backlog.length + ' without a day' : 'all have a day', st.backlog.length ? '' : '');
    }
    return '<div class="gh-top">' + ring(st.pct, colorOf(pid), 92) +
      '<div class="gh-main"><h2>' + (g.icon ? '<span class="g-ic">' + h(g.icon) + '</span> ' : '') + h(p.title) + '</h2><div class="meta">' + badge(st) + metaChips(g) + '</div>' + (g.why ? '<p class="why">' + h(g.why) + '</p>' : '') + '</div>' + days + '</div>' +
      '<div class="gh-tiles">' + tiles + '</div>' + roadHtml(pid, st) +
      (st.reasons.length && !g.completed ? '<div class="reasons' + (st.state === 'tidy' ? ' tidy' : '') + '">' + ic('alert') + ' ' + st.reasons.map(h).join(' · ') + '</div>' : '') + nextLine(pid, st) +
      '<div class="gh-acts">' +
        (g.completed ? '<button class="btn-primary" data-act="toggle-complete" data-id="' + h(pid) + '">Reopen goal</button>'
          : '<button class="btn-primary" data-act="goal-done" data-id="' + h(pid) + '">' + ic('trophy') + ' Goal completed</button>') +
        (!g.completed ? '<button class="btn-text" data-act="plan-goal" data-id="' + h(pid) + '">' + ic('sparkles') + ' Plan it for me</button>' : '') +
        (!g.completed && st.total > 0 ? '<button class="btn-text" data-act="what-if" data-id="' + h(pid) + '">' + ic('sliders') + ' What-If</button>' : '') +
        (!g.completed && g.measure.type === 'hours' ? '<button class="btn-text" data-act="goal-log" data-id="' + h(pid) + '">' + ic('clock') + ' Log time</button>' : '') +
        countBtns(pid, g) + '<span class="spacer"></span>' +
        (!g.completed ? '<button class="btn-text" data-act="toggle-park" data-id="' + h(pid) + '">' + (g.paused ? 'Resume goal' : 'Park goal') + '</button>' : '') +
        '<button class="btn-text" data-act="archive-goal" data-id="' + h(pid) + '">' + ic('inbox') + ' Archive</button></div>';
  }
  function sideSummaryHtml(pid) {
    const st = status(pid);
    return '<h4>' + ic('chart') + ' Progress and forecast</h4>' + progressBlock(pid, st) + histHtml(pid, st) + factsHtml(pid, st);
  }
  function refreshSummary() { const el = document.getElementById('g-summary'); if (el && S.openGoalId) el.innerHTML = summaryHtml(S.openGoalId); const e2 = document.getElementById('g-summary2'); if (e2 && S.openGoalId) e2.innerHTML = sideSummaryHtml(S.openGoalId); }

  function renderDetail() {
    const pid = S.openGoalId, st = status(pid), g = st.g;
    const units = (S.unitsBy[pid] || []);
    const ms = g.milestones.slice().sort((a, b) => (a.date || '9999') < (b.date || '9999') ? -1 : 1);
    const msIds = {}; ms.forEach(m => { msIds[m.id] = 1; });
    const openU = units.filter(u => u.open && !u.arch).sort(byDayThenCreated);
    const doneU = units.filter(u => !u.open || u.arch);
    const mt = g.measure.type;
    let html = '<div class="row" style="margin-bottom:12px"><button class="btn-text" data-act="back">' + ic('back') + ' All goals</button>' +
      (typeof API.openProject === 'function' ? '<span class="spacer"></span><button class="btn-text" data-act="open-project" data-id="' + h(pid) + '">Open project in app</button>' : '') + '</div>' +
      '<div class="card g-hero" style="--gc:' + h(colorOf(pid)) + '"><div id="g-summary">' + summaryHtml(pid) + '</div></div>' +
      '<div class="detail"><div class="d-side"><div class="card"><div id="g-summary2">' + sideSummaryHtml(pid) + '</div></div>' +
      '<div class="card g-set"><details' + (!g.deadline ? ' open' : '') + '><summary>Goal settings</summary><div class="fields">' +
        (typeof API.updateProject === 'function' ? '<label class="f">Goal name<input type="text" id="g-title" maxlength="80" value="' + h(projectById(pid).title) + '" /></label>' : '') +
        '<label class="f">Deadline<input type="date" id="g-deadline" value="' + h(g.deadline) + '" /></label>' +
        '<label class="f">Started on<input type="date" id="g-start" value="' + h(g.startDay) + '" /></label>' +
        '<label class="f">Priority<select id="g-pri">' + [1, 2, 3].map(k => '<option value="' + k + '"' + (g.priority === k ? ' selected' : '') + '>' + PRI[k] + '</option>').join('') + '</select></label>' +
        '<label class="f">Category<input type="text" id="g-cat" list="cat-list" maxlength="30" placeholder="Study, Career…" value="' + h(g.category) + '" /><datalist id="cat-list">' + allCats().map(c => '<option value="' + h(c) + '">').join('') + '</datalist></label>' +
        '<label class="f">Icon<select id="g-icon">' + GOAL_ICONS.map(ic0 => '<option value="' + h(ic0) + '"' + (g.icon === ic0 ? ' selected' : '') + '>' + (ic0 || 'None') + '</option>').join('') + '</select></label>' +
        '<label class="f">Measure progress by<select id="g-type"><option value="tasks"' + (mt === 'tasks' ? ' selected' : '') + '>Tasks completed</option><option value="hours"' + (mt === 'hours' ? ' selected' : '') + '>Hours tracked with the timer</option><option value="count"' + (mt === 'count' ? ' selected' : '') + '>A number I count myself</option></select></label>' +
        '<label class="f">Goal mode<select id="g-mode">' + Object.keys(GOAL_MODES).map(k => '<option value="' + k + '"' + (g.mode === k ? ' selected' : '') + '>' + h(GOAL_MODES[k]) + '</option>').join('') + '</select></label>' +
        (mt !== 'tasks' ? '<label class="f">Target total' + (mt === 'hours' ? ' (hours)' : '') + '<input type="number" id="g-total" min="0" step="1" value="' + h(g.measure.total || '') + '" /></label>' : '') +
        (mt === 'count' ? '<label class="f">What are you counting?<input type="text" id="g-unit" placeholder="applications, chapters…" value="' + h(g.measure.unit) + '" /></label>' : '') +
        '<label class="f">Weekly target (' + h(unitLabel(g)) + ' per week)<input type="number" id="g-weekly" min="0" step="1" value="' + h(g.measure.weekly || '') + '" /></label>' +
        (mt === 'hours' ? '<label class="f">Quick-log / rough-day minimum (min)<input type="number" id="g-minday" min="0" step="5" placeholder="15" value="' + h(g.minDay || '') + '" /></label>' : '') +
        (g.mode === 'exam' ? '<label class="f">Target exam grade<input type="number" id="g-exam-tgt" min="1" step="0.5" value="' + h(g.examTarget || 10) + '" /></label>' : '') +
        (g.mode === 'lang' ? '<label class="f">Skills to balance (comma-separated)<input type="text" id="g-skills" value="' + h(goalSkills(g).join(', ')) + '" /></label>' : '') +
      '</div>' +
      (typeof API.updateProject === 'function' ? '<div class="f" style="margin-top:10px"><span class="small" style="font-weight:600">Goal colour</span><div class="swatches" style="margin-top:4px">' + COLORS.map(c => '<button type="button" class="sw' + (colorOf(pid).toLowerCase() === c ? ' on' : '') + '" data-goal-col="' + c + '" style="background:' + c + '" aria-label="Goal colour ' + c + '"></button>').join('') + '</div></div>' : '') +
      '<label class="f" style="margin-top:12px">Why does this goal matter?<textarea id="g-why" placeholder="One or two sentences…">' + h(g.why) + '</textarea></label>' +
      (typeof API.updateProject !== 'function' ? '<div class="small muted" style="margin-top:6px">Rename the goal or change its colour in the project settings of Super Productivity.</div>' : '') + '</details></div>';

    html += '<div class="section card"><h4>' + ic('milestone') + ' Checkpoints (milestones)</h4>' + (!ms.length ? '<div class="muted small" style="margin-bottom:8px">Break the goal into 2 to 5 checkpoints with dates.</div>' : '');
    ms.forEach(m => {
      const n = openU.filter(u => msOf(g, u.t) === m.id).length;
      html += '<div class="ms"><input type="text" data-ms-title="' + h(m.id) + '" value="' + h(m.title) + '" aria-label="Milestone name" style="flex:1;min-width:140px" />' +
        '<input type="date" data-ms-date="' + h(m.id) + '" value="' + h(m.date || '') + '" aria-label="Milestone date" />' +
        (m.date && m.date < S.today && n ? '<span class="badge behind">passed · ' + n + ' open</span>' : '') +
        (m.date && g.deadline && m.date > g.deadline ? '<span class="warn">after deadline</span>' : '') +
        '<button class="btn-text ib' + (m.done ? ' ms-done-on' : '') + '" data-act="ms-done" data-pid="' + h(pid) + '" data-id="' + h(m.id) + '" title="' + (m.done ? 'Reached. Click to undo' : 'Tick off as reached') + '" aria-label="' + (m.done ? 'Reached: ' : 'Mark as reached: ') + h(m.title) + '">' + ic('check') + (m.done ? ' Reached' : '') + '</button>' +
        '<button class="btn-text ib" data-act="ms-del" data-id="' + h(m.id) + '" aria-label="Delete milestone ' + h(m.title) + '">' + ic('x') + '</button></div>';
    });
    html += '<form class="ms" id="ms-add"><input type="text" id="ms-new-title" placeholder="New milestone…" aria-label="New milestone name" style="flex:1;min-width:140px" required /><input type="date" id="ms-new-date" aria-label="New milestone date" /><button class="btn-primary" type="submit">Add</button></form></div>';
    html += goalNotesHtml(pid) + goalResourcesHtml(pid);

    const msSel = id => ms.length ? '<select id="' + id + '" aria-label="Milestone"><option value="">no milestone</option>' + ms.map(m => '<option value="' + h(m.id) + '">' + h(m.title) + '</option>').join('') + '</select>' : '';
    const skList = g.mode === 'lang' ? goalSkills(g) : [];
    const skSel = skList.length ? '<select id="qa-skill" aria-label="Skill"><option value="">any skill</option>' + skList.map(k => '<option value="' + h(k) + '">' + h(k) + '</option>').join('') + '</select>' : '';
    html += '</div><div class="d-main">' + goalModeHtml(pid, st) + '<div class="section card"><h4>' + ic('plus') + ' Add a task to the plan</h4><form class="row" id="qa">' +
      '<input type="text" id="qa-title" placeholder="What needs doing?" aria-label="Task title" style="flex:2;min-width:180px" required />' +
      '<input type="number" id="qa-min" placeholder="min" min="0" step="5" style="width:80px" aria-label="Estimated minutes" />' +
      '<input type="date" id="qa-day" aria-label="Day, empty for backlog" />' + msSel('qa-ms') + skSel +
      '<select id="qa-en" aria-label="Energy level"><option value="">Any energy</option><option value="high">Deep focus</option><option value="low">Low energy</option></select>' +
      '<button class="btn-primary" type="submit">Add</button></form>' +
      '<div class="btns"><button class="btn-text" data-act="bulk" data-id="' + h(pid) + '">' + ic('list') + ' Paste a list</button>' +
      (API.addTaskRepeatCfg ? '<button class="btn-text" data-act="repeat" data-id="' + h(pid) + '">' + ic('repeat') + ' Repeating block</button>' : '') +
      '<span class="small muted">Leave the date empty to put a task in the backlog.</span></div></div>';

    html += '<div class="section card" style="--gc:' + h(colorOf(pid)) + '"><h4>' + ic('calendar') + ' The plan, week by week</h4>' + (!units.length ? '<div class="muted small">No tasks yet. Add one above, or press "Plan a goal with AI" on the Goals page.</div>' : '');
    const sched = openU.filter(u => u.day), late = sched.filter(u => u.day < S.today), wk0 = wkStart(S.today);
    const sumMin = l => l.reduce((a, u) => a + (u.min || 0), 0);
    const cnt = l => !l.length ? '' : '<span class="muted pl-n">' + l.length + ' task' + (l.length === 1 ? '' : 's') + (sumMin(l) ? ' · ' + fmtMin(sumMin(l)) : '') + '</span>';
    if (late.length) html += '<div class="pl-wk over"><div class="gh"><span class="danger">' + ic('clock') + ' Overdue</span> ' + cnt(late) + '</div>' + late.map(u => unitRow(u, g)).join('') + '</div>';
    const weeks = {};
    sched.filter(u => u.day >= S.today).forEach(u => { const w = wkStart(u.day); (weeks[w] = weeks[w] || { u: [], m: [] }).u.push(u); });
    ms.forEach(m => { if (!m.date || m.date < S.today || m.done) return; const w = wkStart(m.date); (weeks[w] = weeks[w] || { u: [], m: [] }).m.push(m); });
    if (g.deadline && g.deadline >= S.today && !g.completed) { const w = wkStart(g.deadline); (weeks[w] = weeks[w] || { u: [], m: [] }).m.push({ id: '', title: 'Deadline of the goal', date: g.deadline, end: true }); }
    Object.keys(weeks).sort().forEach(w => {
      const k = Math.round(diffDays(wk0, w) / 7), W = weeks[w], md = { month: 'short', day: 'numeric' };
      const days = {}; W.u.forEach(u => { (days[u.day] = days[u.day] || { u: [], m: [] }).u.push(u); }); W.m.forEach(m => { (days[m.date] = days[m.date] || { u: [], m: [] }).m.push(m); });
      html += '<div class="pl-wk' + (k === 0 ? ' now' : '') + '"><div class="gh">' + (k === 0 ? 'This week' : k === 1 ? 'Next week' : 'In ' + k + ' weeks') + ' <span class="muted pl-n">' + h(fmtDay(w, md)) + ' to ' + h(fmtDay(addDays(w, 6), md)) + '</span><span class="spacer"></span>' + cnt(W.u) + '</div>' +
        Object.keys(days).sort().map(d => '<div class="pl-day' + (d === S.today ? ' today' : '') + '">' + h(fmtDay(d, { weekday: 'long', month: 'short', day: 'numeric' })) + (d === S.today ? ' · today' : '') + '</div>' +
          days[d].u.map(u => unitRow(u, g)).join('') +
          days[d].m.map(m => { const n = diffDays(S.today, m.date); return '<div class="pl-ms">' + ic(m.end ? 'flag' : 'milestone') + '<b>' + h(m.title) + '</b><span class="muted small">' + (n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days') + '</span><span class="spacer"></span>' +
            (m.id ? '<button class="btn-text" style="min-height:28px;padding:0 10px;font-size:.78rem" data-act="ms-done" data-pid="' + h(pid) + '" data-id="' + h(m.id) + '">' + ic('check') + ' Reached</button>' : '') + '</div>'; }).join('')).join('') + '</div>';
    });
    const backlog = openU.filter(u => !u.day);
    if (backlog.length) html += '<div class="pl-wk"><div class="gh">' + ic('inbox') + ' No day yet <span class="warn">(' + backlog.length + ')</span><span class="spacer"></span><button class="btn-text" data-act="plan-goal" data-id="' + h(pid) + '">' + ic('sparkles') + ' Plan these</button></div>' + backlog.map(u => unitRow(u, g)).join('') + '</div>';
    if (doneU.length) html += '<details class="grp" style="margin-top:16px"><summary>' + ic('check') + ' Done (' + doneU.length + ')</summary>' + doneU.slice(0, 200).map(u => unitRow(u, g, { plain: u.arch })).join('') + (doneU.length > 200 ? '<div class="small muted">…and ' + (doneU.length - 200) + ' more</div>' : '') + '</details>';
    view.innerHTML = html + '</div></div></div>';
  }
