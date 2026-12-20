  function markers() {
    const m = {};
    goalProjects().forEach(p => {
      const g = goal(p.id); if (g.completed || g.paused) return;
      if (g.deadline) (m[g.deadline] = m[g.deadline] || []).push({ k: 'd', title: p.title, color: colorOf(p.id) });
      g.milestones.forEach(x => { if (x.date) (m[x.date] = m[x.date] || []).push({ k: 'm', title: x.title, goal: p.title, color: colorOf(p.id) }); });
    });
    return m;
  }
  function chipHtml(u, d, side) {
    const overdue = u.open && d && d < S.today, ro = u.arch || u.timed;
    const label = u.t.title + (u.kind === 'parent' ? ' (' + u.subs.filter(s => s.isDone).length + '/' + u.subs.length + ')' : '');
    const g = u.pid ? S.goals[u.pid] : null;
    const mid = side && g ? msOf(g, u.t) : '';
    const msObj = mid && g ? g.milestones.find(m => m.id === mid) : null;
    const lockNote = u.timed ? ' · Fixed time (reschedule in Super Productivity)' : u.arch ? ' · Archived (read-only)' : '';
    return '<div class="chip' + (side ? ' side' : '') + (u.open ? '' : ' done') + (overdue ? ' overdue' : '') + (ro ? ' ro' : '') + '" role="button" tabindex="0" draggable="' + (ro ? 'false' : 'true') + '" data-act="move" data-id="' + h(u.id) + '" data-task="' + h(u.id) + '" style="' + chipStyle(u.pid) + '" title="' + h(label + (u.min ? ' · ' + fmtMin(u.min) : '') + lockNote) + '">' + (ro ? ic('lock') : '') + h(label) + (side && u.min ? ' · ' + fmtMin(u.min) : '') + (msObj ? '<span class="chip-ms">' + ic('milestone') + ' ' + h(msObj.title) + (msObj.date ? ' · ' + h(fmtDay(msObj.date, { month: 'short', day: 'numeric' })) : '') + '</span>' : '') + '</div>';
  }
  function renderCalendar() {
    const nar = narrow();
    if (!S.calMode) S.calMode = (S.set.calDefaultMode === 'week' || S.set.calDefaultMode === 'month') ? S.set.calDefaultMode : (nar ? 'week' : 'month');
    if (!S.calAnchor) S.calAnchor = S.today;
    const mk = markers(), anchor = parseDay(S.calAnchor);
    const by = {}; S.units.forEach(u => { if (u.day) (by[u.day] = by[u.day] || []).push(u); });
    let days = [], title;
    if (S.calMode === 'month') {
      const first = localDay(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
      const last = localDay(new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0));
      for (let d = wkStart(first); d <= last || days.length % 7; d = addDays(d, 1)) days.push(d);
      title = anchor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    } else {
      const a = wkStart(S.calAnchor);
      for (let j = 0; j < 7; j++) days.push(addDays(a, j));
      title = fmtDay(days[0], { month: 'short', day: 'numeric' }) + ' – ' + fmtDay(days[6], { month: 'short', day: 'numeric', year: 'numeric' });
    }
    let uns = S.units.filter(u => u.open && !u.arch && !u.day && u.pid && u.pid !== INBOX_ID && !isNonGoal(u.pid) && projectById(u.pid) && !projectById(u.pid).isArchived);
    if (S.sideFilter) uns = uns.filter(u => u.pid === S.sideFilter);
    const groups = {}; uns.forEach(u => (groups[u.pid] = groups[u.pid] || []).push(u));
    let sideBody = '<select id="side-filter" aria-label="Filter unscheduled tasks by goal" style="width:100%;margin-bottom:8px"><option value="">All goals</option>' +
      goalProjects().map(p => '<option value="' + h(p.id) + '"' + (S.sideFilter === p.id ? ' selected' : '') + '>' + h(p.title) + '</option>').join('') + '</select>' +
      (uns.length ? '<button class="btn-text" data-act="plan-all" style="width:100%;margin-bottom:8px">' + ic('sparkles') + ' Plan my week</button>' : '') +
      '<div class="small muted" style="margin-bottom:8px">' + (nar ? 'Tap a task to give it a day.' : 'Drag onto a day, or click to pick a date.') + '</div>';
    if (!uns.length) sideBody += '<div class="muted small">Nothing unscheduled </div>';
    Object.keys(groups).forEach(pid => { sideBody += '<div class="side-group"><div class="gt"><span class="dot" style="background:' + h(colorOf(pid)) + '"></span>' + h(projectById(pid).title) + '</div>' + groups[pid].map(u => chipHtml(u, null, true)).join('') + '</div>'; });
    const side = nar ? '<details class="card sidebar"><summary>' + ic('inbox') + ' Unscheduled (' + uns.length + ')</summary>' + sideBody + '</details>'
      : '<div class="card sidebar"><h4>' + ic('inbox') + ' Unscheduled (' + uns.length + ')</h4>' + sideBody + '</div>';

    const dots = nar && S.calMode === 'month', maxChips = S.calMode === 'month' ? 4 : 40;
    const names = days.slice(0, 7).map(d => fmtDay(d, { weekday: 'short' }));
    let grid = '<div class="dow' + (S.calMode === 'week' ? ' weekdow' : '') + '">' + names.map(n => '<div>' + h(n) + '</div>').join('') + '</div><div class="grid ' + S.calMode + '">';
    days.forEach(d => {
      const items = (by[d] || []).slice().sort((a, b) => (a.open === b.open ? 0 : a.open ? -1 : 1));
      const mins = items.filter(u => u.open).reduce((a, u) => a + u.min, 0);
      const cls = 'day' + (d === S.today ? ' today' : '') + (mins > limitFor(d) ? ' over' : '') + (d < S.today ? ' past' : '') + (S.calMode === 'month' && parseDay(d).getMonth() !== anchor.getMonth() ? ' other' : '');
      const label = S.calMode === 'week' ? fmtDay(d) : String(parseDay(d).getDate());
      grid += '<div class="' + cls + '" role="button" tabindex="0" data-act="add-day" data-day="' + d + '" aria-label="' + h(fmtDay(d, { weekday: 'long', month: 'long', day: 'numeric' }) + ', ' + items.length + ' tasks, ' + fmtMin(mins) + ' planned') + '">' +
        '<div class="dh"><span class="dn">' + h(label) + '</span>' + (mins && !dots ? '<span class="mins">' + fmtMin(mins) + '</span>' : '') + '</div>';
      if (dots) {
        const mm = mk[d] || [];
        grid += '<div class="dots">' + mm.map(m => '<span title="' + h(m.title) + '">' + (m.k === 'd' ? '' + ic('flag') + '' : '' + ic('milestone') + '') + '</span>').join('') +
          items.slice(0, 5).map(u => '<span class="dot" style="background:' + h(u.pid ? colorOf(u.pid) : '#757575') + (u.open ? '' : ';opacity:.4') + '"></span>').join('') +
          (items.length > 5 ? '<span class="more">+' + (items.length - 5) + '</span>' : '') + '</div>' + (mins ? '<div class="more">' + fmtMin(mins) + '</div>' : '');
      } else {
        (mk[d] || []).forEach(m => { grid += '<div class="marker" style="color:' + h(m.color) + '" title="' + h(m.k === 'd' ? 'Deadline: ' + m.title : 'Milestone: ' + m.title + ' (' + m.goal + ')') + '">' + (m.k === 'd' ? '' + ic('flag') + ' ' : '' + ic('milestone') + ' ') + h(m.title) + '</div>'; });
        items.slice(0, maxChips).forEach(u => { grid += chipHtml(u, d, false); });
        if (items.length > maxChips) grid += '<div class="more">+' + (items.length - maxChips) + ' more</div>';
      }
      grid += '</div>';
    });
    grid += '</div>';
    const gridOut = S.calMode === 'timeweek' ? renderTimeWeekGrid(days, by, mk) : grid;
    view.innerHTML = '<div class="cal-layout">' + side + '<div>' +
      '<div class="row cal-head"><button class="btn-text ib" data-act="prev" aria-label="Previous">' + ic('left') + '</button><button class="btn-text" data-act="cal-today">Today</button><button class="btn-text ib" data-act="next" aria-label="Next">' + ic('right') + '</button>' +
      '<h3>' + h(title) + '</h3><span class="spacer"></span>' +
      '<button class="btn-text" data-act="ics-export" title="Export deadlines, tasks, and repeating blocks to Google or Apple Calendar">' + ic('download') + ' Export .ics</button>' +
      '<div class="seg"><button class="' + (S.calMode === 'month' ? 'btn-primary' : 'btn-text') + '" data-act="mode" data-mode="month">Month</button>' +
      '<button class="' + (S.calMode === 'week' ? 'btn-primary' : 'btn-text') + '" data-act="mode" data-mode="week">Week</button>' +
      '<button class="' + (S.calMode === 'timeweek' ? 'btn-primary' : 'btn-text') + '" data-act="mode" data-mode="timeweek">Hours</button></div></div>' + gridOut +
      '<div class="row legend muted"><span>' + ic('flag') + ' goal deadline</span><span>' + ic('milestone') + ' milestone</span><span>' + ic('lock') + ' fixed time (edit in app)</span><span><span class="mins red">red</span> day over its limit</span><span>' + (dots ? 'Tap a day to see and add tasks' : 'Click a task to move it, an empty spot to add one') + '</span></div></div></div>';
  }

  function renderReview() {
    if (!S.reviewAnchor) S.reviewAnchor = S.today;
    const wr = weekRange(S.reviewAnchor), isCur = S.today >= wr[0] && S.today <= wr[1];
    const ps = goalProjects().filter(p => !goal(p.id).completed && !goal(p.id).paused);
    const overdue = S.units.filter(u => u.open && !u.arch && u.day && u.day < S.today);
    let html = '<div class="row cal-head"><button class="btn-text ib" data-act="rv-prev" aria-label="Previous week">' + ic('left') + '</button><button class="btn-text" data-act="rv-today">This week</button><button class="btn-text ib" data-act="rv-next" aria-label="Next week">' + ic('right') + '</button>' +
      '<h3>' + h(fmtDay(wr[0], { month: 'short', day: 'numeric' }) + ' – ' + fmtDay(wr[1], { month: 'short', day: 'numeric' })) + '</h3><span class="spacer"></span>' +
      '<button class="btn-text" data-act="ai-review">' + ic('sparkles') + ' AI review</button>' +
      '<button class="btn-text" data-act="month-report">' + ic('chart') + ' Monthly report</button>' +
      (isCur ? '<button class="btn-primary" data-act="rv-done">' + ic('check') + ' Review done</button>' : '') + '</div>';
    if (!ps.length) { view.innerHTML = html + '<div class="state muted">No active goals to review yet.</div>'; return; }
    let totH = 0, totT = 0, hit = 0, withT = 0;
    const cards = ps.map(p => {
      const g = goal(p.id), st = status(p.id), ls = S.leaves[p.id] || [], ul = h(unitLabel(g));
      let ms = 0; ls.forEach(t => { const o = t.timeSpentOnDay || {}; Object.keys(o).forEach(d => { if (d >= wr[0] && d <= wr[1] && typeof o[d] === 'number') ms += o[d]; }); });
      const doneN = ls.filter(t => t.isDone && t.doneOn && logicalDay(t.doneOn) >= wr[0] && logicalDay(t.doneOn) <= wr[1]).length;
      const wv = valueIn(p.id, wr[0], wr[1]), wt = +g.measure.weekly || 0;
      const planned = (S.unitsBy[p.id] || []).filter(u => u.open && !u.arch && u.day >= wr[0] && u.day <= wr[1]).length;
      totH += ms / 3600000; totT += doneN; if (wt) { withT++; if (wv >= wt) hit++; }
      return '<div class="card rv-card" style="--gc:' + h(colorOf(p.id)) + '"><div class="gd-top"><b class="gd-title">' + h(p.title) + '</b>' + badge(st) + '</div>' +
        (wt ? '<div class="rv-big"><b' + (wv >= wt ? ' class="ms-done-on"' : '') + '>' + fmtVal(g, wv) + ' / ' + fmtVal(g, wt) + ' ' + ul + (wv >= wt ? ' ✓' : '') + '</b><span class="small muted">Weekly target' + (wv >= wt ? ' reached' : (isCur ? '' : ' <span class="danger">missed</span>')) + '</span></div>' +
          '<div class="bar"><div class="fill" style="width:' + clamp(Math.round(wv / wt * 100), 0, 100) + '%"></div></div>'
          : '<div class="rv-big"><span class="small muted">No weekly target set.</span></div>') +
        '<div class="rv-facts"><span><b>' + (Math.round(ms / 360000) / 10) + ' h</b> tracked</span><span><b>' + doneN + '</b> task' + (doneN === 1 ? '' : 's') + ' done</span><span><b>' + planned + '</b> still planned</span></div>' +
        '<div class="small muted">Overall ' + st.pct + '%' + (st.expected != null ? ' (should be ' + st.expected + '%)' : '') + (st.need != null ? ' · needs about ' + (Math.round(st.need * 10) / 10) + ' ' + ul + ' per week' : '') + '</div>' +
        (isCur && st.stalled && !st.reached ? '<div class="hint">' + ic('alert') + ' Nothing planned in the next 7 days. <button class="btn-text" data-act="next-step" data-id="' + h(p.id) + '">Schedule next step</button></div>' : '') +
        '<div class="btns"><button class="btn-text" data-act="open-goal" data-id="' + h(p.id) + '">Open goal</button></div></div>';
    }).join('');
    const tile = (num, label, cls) => '<div class="tile ' + cls + '"><div class="tile-n">' + num + '</div><div class="small muted">' + label + '</div></div>';
    html += '<div class="tiles rv-tiles">' + tile((Math.round(totH * 10) / 10) + ' h', 'tracked this week', '') + tile(totT, 'task' + (totT === 1 ? '' : 's') + ' done', '') +
      (withT ? tile(hit + ' / ' + withT, 'weekly targets reached', hit === withT ? 'yes' : '') : '') +
      (isCur ? tile(overdue.length, 'task' + (overdue.length === 1 ? '' : 's') + ' slipped', overdue.length ? 'no' : 'yes') : '') +
      (S.set.lastReviewDay ? tile(h(fmtDay(S.set.lastReviewDay, { month: 'short', day: 'numeric' })), 'last review', '') : '') + '</div>';
    if (isCur && overdue.length) html += '<div class="card alert-card" style="margin-bottom:16px"><div class="row"><b class="spacer">' + ic('clock') + ' ' + overdue.length + ' task' + (overdue.length > 1 ? 's' : '') + ' slipped</b><button class="btn-primary" data-act="plan-overdue">Move to this week</button><button class="btn-text" data-act="plan-overdue-next">Move to next week</button></div>' +
      overdue.slice(0, 12).map(u => '<div class="small" style="margin-top:4px">• ' + h(u.t.title) + ' <span class="muted">was ' + h(fmtDay(u.day)) + '</span></div>').join('') + (overdue.length > 12 ? '<div class="small muted">…and ' + (overdue.length - 12) + ' more</div>' : '') + '</div>';
    html += lifeBalanceHtml(wr);
    const nt = S.set.reviewNotes[wr[0]] || {};
    view.innerHTML = html + '<div class="sec-h">' + ic('target') + ' Goal by goal</div><div class="rv-grid">' + cards + '</div>' +
      '<div class="sec-h" style="margin-top:22px">' + ic('list') + ' Notes for this week</div><div class="card"><div class="rv-notes">' +
      '<label class="f">What went well?<textarea data-rn="good" rows="4" placeholder="One or two lines…">' + h(nt.good || '') + '</textarea></label>' +
      '<label class="f">What got in the way?<textarea data-rn="bad" rows="4" placeholder="Be honest, it is only for you…">' + h(nt.bad || '') + '</textarea></label>' +
      '<label class="f">What will I change next week?<textarea data-rn="next" rows="4" placeholder="One concrete change…">' + h(nt.next || '') + '</textarea></label></div>' +
      '<div class="small muted" style="margin-top:8px">Saved when you click outside a box. Use the arrows at the top to read earlier weeks.</div></div>';
  }

  // ---------- year: roadmap, quarter focus, month plan, heatmap ----------
  function renderYear() {
    const thisYear = +S.today.slice(0, 4);
    if (!S.yearAnchor) S.yearAnchor = thisYear;
    if (!S.planMonth) S.planMonth = S.today.slice(0, 7);
    const Y = S.yearAnchor, y0 = Y + '-01-01', y1 = Y + '-12-31', days = diffDays(y0, y1) + 1;
    const pos = d => clamp(diffDays(y0, d) / days * 100, 0, 100);
    const ps = goalProjects().filter(p => !goal(p.id).completed || (goal(p.id).deadline || '').slice(0, 4) === String(Y));
    const months = []; for (let m = 0; m < 12; m++) months.push(new Date(Y, m, 1).toLocaleDateString(undefined, { month: 'short' }));
    let html = '<div class="row cal-head"><button class="btn-text ib" data-act="yr-prev" aria-label="Previous year">' + ic('left') + '</button><button class="btn-text" data-act="yr-today">This year</button><button class="btn-text ib" data-act="yr-next" aria-label="Next year">' + ic('right') + '</button><h3>' + Y + '</h3><span class="spacer"></span><button class="btn-text" data-act="month-report">' + ic('chart') + ' Monthly report</button></div>';
    if (!ps.length) { view.innerHTML = html + '<div class="state"><h3>Nothing to show for ' + Y + '</h3><p class="muted">Create a goal with a start date and a deadline and it appears here as a bar across the year.</p><div class="btns" style="justify-content:center"><button class="btn-primary" data-act="new-goal">' + ic('plus') + ' New goal</button></div></div>'; return; }

    // 1. roadmap
    const dated = ps.filter(p => { const g = goal(p.id); return g.deadline && (g.startDay || g.deadline) <= y1 && g.deadline >= y0; });
    const undated = ps.filter(p => dated.indexOf(p) < 0 && !goal(p.id).deadline && !goal(p.id).completed);
    html += '<div class="card"><h4>' + ic('flag') + ' Roadmap</h4><div class="rm"><div class="rm-months">' + months.map(m => '<span>' + h(m) + '</span>').join('') + '</div>' +
      '<div class="rm-body">' + months.map((m, i) => '<i class="rm-grid" style="left:' + (i / 12 * 100) + '%"></i>').join('') +
      (Y === thisYear ? '<i class="rm-today" style="left:' + pos(S.today) + '%" title="Today"></i>' : '') +
      (dated.length ? dated.map(p => {
        const g = goal(p.id), st = status(p.id), a = g.startDay && g.startDay <= g.deadline ? g.startDay : g.deadline;
        const l = pos(a < y0 ? y0 : a), r = pos(g.deadline > y1 ? y1 : addDays(g.deadline, 1)), w = Math.max(r - l, 0.8), out = w < 22, txt = h(p.title) + ' · ' + st.pct + '%' + (g.paused ? ' · parked' : '');
        return '<div class="rm-row" role="button" tabindex="0" data-act="open-goal" data-id="' + h(p.id) + '"><div class="rm-bar' + (g.paused ? ' parked' : '') + '" style="left:' + l + '%;width:' + w + '%;--gc:' + h(colorOf(p.id)) + '" title="' + h(p.title) + ': ' + h(fmtDay(a)) + ' to ' + h(fmtDay(g.deadline)) + '"><i style="width:' + st.pct + '%"></i>' + (out ? '' : '<span>' + txt + '</span>') + '</div>' + (out ? '<span class="rm-lbl" style="' + (l > 50 ? 'right:' + (100 - l) + '%' : 'left:' + (l + w) + '%') + '">' + txt + '</span>' : '') +
          g.milestones.filter(m => m.date && m.date >= y0 && m.date <= y1).map(m => '<b class="rm-ms" style="left:' + pos(m.date) + '%" title="' + h(m.title) + ' · ' + h(fmtDay(m.date)) + '"></b>').join('') + '</div>';
      }).join('') : '<div class="small muted" style="padding:14px 0">No goal has dates inside ' + Y + '.</div>') + '</div></div>' +
      '<div class="small muted" style="margin-top:8px">Each bar runs from a goal\'s start to its deadline; the filled part is progress. Diamonds are milestones' + (Y === thisYear ? ', the vertical line is today' : '') + '.</div>' +
      (undated.length ? '<div class="hint">' + ic('alert') + ' Not on the roadmap because they have no deadline: ' + undated.map(p => h(p.title)).join(', ') + '.</div>' : '') + '</div>';

    // 2. quarter focus
    const q = activeThisQuarter(), qr = quarterRange(S.today);
    html += '<div class="yr-2"><div class="card' + (q.length > 3 ? ' alert-card' : '') + '"><h4>' + ic('target') + ' Focus for quarter ' + qr[2] + ' (' + h(fmtDay(qr[0], { month: 'short', day: 'numeric' })) + ' – ' + h(fmtDay(qr[1], { month: 'short', day: 'numeric' })) + ')</h4>' +
      (q.length > 3 ? '<p class="danger" style="margin:0 0 8px">' + q.length + ' goals are active this quarter. More than three usually means none gets finished. Park the ones that can wait.</p>' : '') +
      (q.length ? q.map(p => '<div class="row" style="padding:4px 0"><span class="dot" style="background:' + h(colorOf(p.id)) + '"></span><span class="spacer">' + h(p.title) + '</span>' + badge(status(p.id)) + '<button class="btn-text" data-act="toggle-park" data-id="' + h(p.id) + '">Park</button></div>').join('') : '<div class="small muted">No active goals this quarter.</div>') +
      (() => { const parked = goalProjects().filter(p => goal(p.id).paused && !goal(p.id).completed); return parked.length ? '<div class="small muted" style="margin-top:8px">Parked: ' + parked.map(p => h(p.title) + ' <button class="btn-text" style="min-height:26px;padding:0 8px" data-act="toggle-park" data-id="' + h(p.id) + '">Resume</button>').join(' ') + '</div>' : ''; })() + '</div>';

    // 3. month plan
    const pm = S.planMonth, pmA = pm + '-01', pmB = localDay(new Date(+pm.slice(0, 4), +pm.slice(5, 7), 0));
    const act = goalProjects().filter(p => !goal(p.id).completed && !goal(p.id).paused);
    let planTot = 0, realTot = 0;
    const rowsMp = act.map(p => {
      const g = goal(p.id), plan = +g.monthPlan[pm] || 0, real = spentMs(p.id, pmA, pmB) / 3600000;
      planTot += plan; realTot += real;
      return '<div class="mp-row"><span class="dot" style="background:' + h(colorOf(p.id)) + '"></span><span class="mp-t">' + h(p.title) + '</span>' +
        '<label class="small muted row" style="gap:6px">Planned<input type="number" min="0" step="1" data-mp="' + h(p.id) + '" value="' + (plan || '') + '" placeholder="0" aria-label="Planned hours for ' + h(p.title) + '" style="width:76px" /> h</label>' +
        '<div class="mp-bar"><div class="bar thin" style="--gc:' + h(colorOf(p.id)) + '"><div class="fill" style="width:' + (plan ? clamp(Math.round(real / plan * 100), 0, 100) : 0) + '%"></div></div><span class="small ' + (plan && real >= plan ? '' : 'muted') + '">' + (Math.round(real * 10) / 10) + ' h logged' + (plan ? ' of ' + plan + ' h' + (real >= plan ? ' ✓' : '') : '') + '</span></div></div>';
    }).join('');
    html += '<div class="card"><div class="row"><h4 class="spacer" style="margin:0">' + ic('clock') + ' Month plan</h4><button class="btn-text ib" data-act="mp-prev" aria-label="Previous month">' + ic('left') + '</button><b>' + h(fmtDay(pmA, { month: 'long', year: 'numeric' })) + '</b><button class="btn-text ib" data-act="mp-next" aria-label="Next month">' + ic('right') + '</button></div>' +
      (act.length ? rowsMp + '<div class="small muted" style="margin-top:8px">Total: ' + (Math.round(realTot * 10) / 10) + ' h logged of ' + planTot + ' h planned. Logged hours come from the timer and from "Log 15 / 30 min".</div>' : '<div class="small muted" style="margin-top:8px">No active goals to plan.</div>') + '</div></div>';

    // 4. heatmap
    const hg = S.heatGoal && projectById(S.heatGoal) ? S.heatGoal : '';
    const perDay = {}; let maxMs = 0, totMs = 0, activeDays = 0;
    (hg ? [projectById(hg)] : goalProjects()).forEach(p => (S.leaves[p.id] || []).forEach(t => { const o = t.timeSpentOnDay || {}; Object.keys(o).forEach(d => { if (d >= y0 && d <= y1 && o[d] > 0) perDay[d] = (perDay[d] || 0) + o[d]; }); }));
    Object.keys(perDay).forEach(d => { maxMs = Math.max(maxMs, perDay[d]); totMs += perDay[d]; activeDays++; });
    const first = wkStart(y0); let cells = '';
    for (let d = first; d <= y1; d = addDays(d, 1)) {
      const inYear = d >= y0, v = perDay[d] || 0, lvl = !v ? 0 : Math.min(4, 1 + Math.floor(v / maxMs * 3.999));
      cells += '<i class="hm-c' + (inYear ? ' l' + lvl : ' out') + (d === S.today ? ' now' : '') + '"' + (inYear ? ' title="' + h(fmtDay(d)) + ': ' + (v ? fmtMin(v / 60000) : 'nothing') + '"' : '') + '></i>';
    }
    const nW = Math.ceil((diffDays(first, y1) + 1) / 7); let mo = '';
    for (let w = 0; w < nW; w++) { const e = addDays(first, w * 7 + 6); if (+e.slice(0, 4) === Y && +e.slice(8, 10) <= 7) mo += '<span style="grid-column:' + (w + 1) + '">' + h(months[+e.slice(5, 7) - 1]) + '</span>'; }
    html += '<div class="card section" style="--hc:' + h(hg ? colorOf(hg) : 'var(--pri)') + '"><div class="row"><h4 class="spacer" style="margin:0">' + ic('sun') + ' Time spent in ' + Y + '</h4><select id="heat-goal" aria-label="Show time for"><option value="">All goals</option>' + goalProjects().map(p => '<option value="' + h(p.id) + '"' + (hg === p.id ? ' selected' : '') + '>' + h(p.title) + '</option>').join('') + '</select></div>' +
      '<div class="hm-wrap"><div class="hm-in"><div class="hm-mo" style="grid-template-columns:repeat(' + nW + ',minmax(0,1fr))">' + mo + '</div><div class="hm">' + cells + '</div></div></div>' +
      '<div class="small muted" style="margin-top:8px">' + (activeDays ? fmtMin(totMs / 60000) + ' on ' + activeDays + ' day' + (activeDays === 1 ? '' : 's') + '. One square is one day. <span class="hm-leg">Less <i class="hm-c"></i><i class="hm-c l1"></i><i class="hm-c l2"></i><i class="hm-c l3"></i><i class="hm-c l4"></i> More</span>' : 'No time recorded in ' + Y + ' yet. Use the timer or "Log 15 / 30 min" on a task and the squares fill in.') + '</div></div>';
    view.innerHTML = html;
  }

  // ---------- guide ----------
  function renderGuide() {
    const go = (tab, label) => '<button class="btn-text" data-act="go-tab" data-t="' + tab + '">' + label + '</button>';
    const steps = [
      ['A finish line you can check', '"Get better at Spanish" can never be done. "Pass the B2 exam by 30 June" can. If you cannot say exactly how you would know it is achieved, it is not a goal yet.',
        'In the app: the deadline and the target of a goal.', '<button class="btn-text" data-act="new-goal">' + ic('plus') + ' New goal</button>'],
      ['A number you count every week', 'Hours studied, applications sent, chapters finished. Pick the thing you control (the work), not the result (the grade, the job offer). The result follows the number.',
        'In the app: the weekly target, the timer, "Log 15 / 30 min" and the +1 button.', go('today', 'Open Today')],
      ['The honest maths', 'Total needed ÷ weeks left = what you must do per week. If that is more than the time you really have, change the deadline or the target now. A plan that needs 15 hours a week from someone who has 6 has already failed.',
        'In the app: the forecast on every goal. It only counts work you really recorded.', go('goals', 'Open Goals')],
      ['A next step small enough to start today', 'Not "study Spanish" but "unit 4 grammar, 45 minutes". Every goal should always have its next one or two tasks sitting on a specific day.',
        'In the app: Today, and the warning "nothing planned in the next 7 days".', go('today', 'Open Today')],
      ['A fixed time in your week', 'Goals that depend on "when I have time" lose. The same days and hours each week, treated like an appointment.',
        'In the app: "Repeating block" on a goal page, and the calendar.', go('calendar', 'Open Calendar')],
      ['A weekly check, ten minutes', 'Did I hit my number? What slipped? Move it or drop it. Most people skip this step, and it is the one that catches a goal going wrong while there is still time to fix it.',
        'In the app: the Week review. Today reminds you when it is due.', go('review', 'Open Week review')]
    ];
    view.innerHTML = '<div class="guide"><div class="eyebrow">Guide</div><h1>What it takes to reach a goal</h1>' +
      '<p class="muted">Six things. They are the same for a small goal and a big one; a big goal just needs each of them for longer.</p><div class="g-grid">' +
      steps.map((x, i) => '<div class="card g-step"><div class="g-num">' + (i + 1) + '</div><div class="g-body"><h3>' + h(x[0]) + '</h3><p>' + h(x[1]) + '</p><div class="g-where"><span class="small muted">' + h(x[2]) + '</span>' + x[3] + '</div></div></div>').join('') +
      '</div><div class="g-grid g-extra"><div class="card g-note"><h4>' + ic('alert') + ' Two rules that matter as much as the six</h4>' +
        '<p><b>Few goals at once.</b> Three active at most. Everything else is parked, not abandoned.</p>' +
        '<p><b>Missing a day is normal; missing two in a row is the warning.</b> Do not restart the plan. Just do the next task.</p>' +
        '<div class="g-where"><span class="small muted">In the app: "Park goal" on a goal page, the quarter focus on the Year screen, and the streak on Today.</span>' + go('year', 'Open Year') + '</div></div>' +
      '<div class="card g-note"><h4>' + ic('milestone') + ' Small goal or big goal?</h4>' +
        '<p>A small goal can go straight from the finish line (1) to the next step (4). A big goal needs milestones in between: a checkpoint every few weeks, so you always have something close enough to aim at.</p>' +
        '<div class="g-where"><span class="small muted">Not sure how to shape a goal? The AI prompt asks you these questions one at a time and does the maths with you.</span><button class="btn-primary" data-act="ai-goal">' + ic('sparkles') + ' Plan a goal with AI</button></div></div></div></div>';
  }

  function renderSettings() {
    const allProjs = allManagedProjects();
    view.innerHTML = '<div class="pg-h"><div class="pg-t"><h2>Settings</h2><div class="small muted">Change something, then press Save.</div></div></div>' +
      '<div class="set-grid"><div class="card"><h4>' + ic('clock') + ' Time per day</h4><div class="fields">' +
      '<label class="f">Weekday limit (minutes)<input type="number" id="set-limit" min="0" step="15" value="' + h(S.set.dailyLimitMin) + '" /></label>' +
      '<label class="f">Weekend limit (minutes)<input type="number" id="set-wlimit" min="0" step="15" value="' + h(S.set.weekendLimitMin) + '" /></label>' +
      '<label class="f">Week starts on<select id="set-ws"><option value="1"' + (S.set.weekStart === 1 ? ' selected' : '') + '>Monday</option><option value="0"' + (S.set.weekStart === 0 ? ' selected' : '') + '>Sunday</option></select></label>' +
      '<label class="f">Default calendar view<select id="set-calmode"><option value="auto"' + (S.set.calDefaultMode === 'auto' ? ' selected' : '') + '>Auto (Month on PC, Week on phone)</option><option value="week"' + (S.set.calDefaultMode === 'week' ? ' selected' : '') + '>Week</option><option value="month"' + (S.set.calDefaultMode === 'month' ? ' selected' : '') + '>Month</option></select></label>' +
      '<label class="f">Default length for unestimated tasks (min)<input type="number" id="set-defest" min="5" step="5" value="' + h(S.set.defaultEstMin || 30) + '" /></label>' +
      '<label class="f">Best time for deep focus<select id="set-peak"><option value="morning"' + (S.set.peakFocus === 'morning' ? ' selected' : '') + '>Morning</option><option value="afternoon"' + (S.set.peakFocus === 'afternoon' ? ' selected' : '') + '>Afternoon</option><option value="evening"' + (S.set.peakFocus === 'evening' ? ' selected' : '') + '>Evening</option></select></label>' +
      '<label class="f">Streak shields per month (free skip days)<input type="number" id="set-shields" min="0" max="10" step="1" value="' + h(S.set.streakShieldsPerMonth != null ? S.set.streakShieldsPerMonth : 2) + '" /></label></div>' +
      '<label class="ck" style="margin-top:8px"><input type="checkbox" id="set-realest"' + (S.set.useRealEst ? ' checked' : '') + ' /> Adjust auto-planner times using my real estimate pace</label>' +
      '<p class="small muted set-note">Days planned above the limit turn red, and auto-planning never fills a day past it. Set a limit to 0 to keep that kind of day free.</p></div>' +
      '<div class="card"><h4>' + ic('sun') + ' Reminders</h4><div class="fields">' +
      '<label class="f">Reminders<select id="set-rem"><option value="1"' + (S.set.reminders.on ? ' selected' : '') + '>On</option><option value="0"' + (!S.set.reminders.on ? ' selected' : '') + '>Off</option></select></label>' +
      '<label class="f">Morning: today\'s plan<input type="time" id="set-rem-m" value="' + h(S.set.reminders.morning) + '" /></label>' +
      '<label class="f">Evening: did I work on my goals?<input type="time" id="set-rem-e" value="' + h(S.set.reminders.evening) + '" /></label></div>' +
      '<p class="small muted set-note">Reminders appear as a desktop or browser notification while the app is open. The evening one also tells you when your weekly review is due.</p>' +
      '<div class="btns"><button class="btn-text" data-act="test-reminder">Send a test reminder</button></div></div>' +
      '<div class="card"><h4>' + ic('target') + ' Projects tracked as goals</h4>' +
      '<p class="small muted" style="margin:0 0 8px">Untick regular projects (like Chores or Admin) so they stay out of your Goals list and reminders, while their tasks still count toward your daily time limit.</p>' +
      (allProjs.length ? '<div class="proj-list">' + allProjs.map(p => '<label class="ck"><input type="checkbox" data-goal-proj="' + h(p.id) + '"' + (!isNonGoal(p.id) ? ' checked' : '') + ' /> <span class="dot" style="background:' + h(colorOf(p.id)) + '"></span> <span>' + h(p.title) + '</span></label>').join('') + '</div>' : '<div class="small muted">No projects yet.</div>') + '</div>' +
      '<div class="card"><h4>' + ic('download') + ' Backup and export</h4>' +
      '<p class="small muted" style="margin:0 0 10px">Save a copy of all your goal settings, milestones, logs and review notes as one file, export a Markdown summary, or export an .ics file for Google / Apple Calendar.</p>' +
      '<div class="btns" style="margin-top:0"><button class="btn-text" data-act="backup-export">' + ic('download') + ' Download backup</button>' +
      '<button class="btn-text" data-act="backup-restore">' + ic('upload') + ' Restore backup</button>' +
      '<button class="btn-text" data-act="md-export">' + ic('list') + ' Markdown summary</button>' +
      '<button class="btn-text" data-act="ics-export">' + ic('calendar') + ' Calendar (.ics)</button></div></div>' +
      '<div class="card"><h4>' + ic('cloud') + ' Phone app &amp; Cloud Sync</h4>' +
      (() => {
        const sc = loadSyncCfg();
        const synced = !!(sc.token && sc.gistId);
        return '<p class="small muted" style="margin:0 0 10px">' + (synced ? 'Connected to your private cloud vault' + (sc.lastSyncAt ? ' (last synced ' + h(new Date(sc.lastSyncAt).toLocaleString()) + ')' : '') + '.' : 'Keep your phone and laptop automatically in sync using a free private GitHub Gist, or install this page onto your phone home screen for offline use.') + '</p>' +
          '<div class="btns" style="margin-top:0"><button class="btn-primary" data-act="cloud-sync">' + ic('cloud') + (synced ? ' Manage cloud sync' : ' Set up Cloud Sync') + '</button>' +
          '<button class="btn-text" data-act="install-pwa">' + ic('download') + ' Install on phone / PC</button></div>';
      })() + '</div>' +
      '<div class="card"><h4>' + ic('sliders') + ' Appearance &amp; theme</h4><div class="fields">' +
      '<label class="f">Theme<select id="set-theme"><option value="auto"' + (S.set.themeMode === 'auto' ? ' selected' : '') + '>Auto (match app / system)</option><option value="light"' + (S.set.themeMode === 'light' ? ' selected' : '') + '>Light</option><option value="dark"' + (S.set.themeMode === 'dark' ? ' selected' : '') + '>Dark</option></select></label></div>' +
      '<div class="f" style="margin-top:8px"><span class="small" style="font-weight:600">Accent colour</span><div class="swatches" style="margin-top:4px"><button type="button" class="sw' + (!S.set.accent ? ' on' : '') + '" data-accent="" style="background:linear-gradient(135deg,#2196f3,#9c27b0)" title="Default" aria-label="Default accent"></button>' +
        COLORS.map(c => '<button type="button" class="sw' + (S.set.accent === c ? ' on' : '') + '" data-accent="' + c + '" style="background:' + c + '" aria-label="Accent ' + c + '"></button>').join('') + '</div></div>' +
      (IS_STANDALONE ? '<p class="small muted set-note">' + ic('sparkles') + ' Running in <b>Direct Browser Mode</b> — your goals and tasks are stored safely in this browser and work offline. Use Cloud Sync or Backup / Restore to share across devices.</p>' : '') + '</div>' +
      '<div class="card"><h4>' + ic('shield') + ' Health and self-check</h4>' +
      '<p class="small muted" style="margin:0 0 10px">v' + h(VERSION) + ' · ' + goalProjects().length + ' goals · ' + S.tasks.length + ' active tasks · ' + S.archived.length + ' archived tasks.' + (IS_STANDALONE ? ' Press Ctrl+K anytime for Quick Command.' : ' Tip: bind a keyboard shortcut under Super Productivity → Settings → Keyboard Shortcuts → Plugin Shortcuts.') + '</p>' +
      '<div class="btns" style="margin-top:0"><button class="btn-text" data-act="diagnostics">' + ic('shield') + ' Run self-check</button><button class="btn-text" data-act="ai-chat">' + ic('sparkles') + ' AI Coach</button></div></div></div>' +
      '<div class="set-save"><button class="btn-primary" data-act="save-settings">' + ic('check') + ' Save</button>' +
      '<span class="small muted">' + (IS_STANDALONE ? 'All changes save locally in this browser right away, and sync automatically whenever Phone ↔ PC Cloud Sync is connected.' : 'Every goal is a project in Super Productivity. Giving a task a day here sets its due day, so it also appears in the app\'s own Today and Planner views. Goal details sync with your normal Super Productivity sync.') + '</span></div>';
  }
