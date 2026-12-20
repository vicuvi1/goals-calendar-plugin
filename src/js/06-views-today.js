  function streakHtml() {
    const k = streak();
    if (k.idle == null) return '';
    const shBtn = '<button class="btn-text sh-btn" data-act="use-shield" title="Protect a rest day without breaking your streak">' + ic('shield') + ' ' + (k.shieldedToday ? 'Shielded' : k.shieldsLeft + ' shield' + (k.shieldsLeft === 1 ? '' : 's')) + '</button>';
    if (k.n > 0) return ' · <b>' + k.n + '-day streak</b>' + (k.today ? '' : k.shieldedToday ? ' <span class="muted">(rest day shielded)</span>' : ' <span class="warn">(nothing recorded today yet)</span>') + shBtn;
    return ' · <span class="danger">no work recorded for ' + k.idle + ' day' + (k.idle === 1 ? '' : 's') + '</span>' + shBtn;
  }
  function renderToday() {
    const open = S.units.filter(u => u.open && !u.arch);
    const overdue = open.filter(u => u.day && u.day < S.today).sort(byDayThenCreated);
    const todayU = S.units.filter(u => u.day === S.today && !u.arch);
    const mins = dayLoad(S.today), lim = limitFor(S.today);
    const hasOv = !!(S.set.dayLimitOverride && S.set.dayLimitOverride.day === S.today);
    const gAcc = mins > 0 ? estAccuracy(null) : null;
    const realMins = gAcc && gAcc.ratio > 1.15 ? Math.round(mins * clamp(gAcc.ratio, 1, 2.0)) : 0;
    const doneN = todayU.filter(u => !u.open).length;
    let html = '<div class="hero"><div class="hero-main"><div class="eyebrow">Today</div><h1>' + h(fmtDay(S.today, { weekday: 'long', month: 'long', day: 'numeric' })) + '</h1>' +
      '<div class="muted" style="margin-top:4px">' + (todayU.length ? doneN + ' of ' + todayU.length + ' task' + (todayU.length > 1 ? 's' : '') + ' done' : 'Nothing planned yet') + (overdue.length ? ' · <span class="danger">' + overdue.length + ' overdue</span>' : '') + streakHtml() + '</div></div>' +
      '<div class="hero-close">' + (S.set.lastCheckInDay !== S.today ? '<button class="btn-text" data-act="morning-checkin">' + ic('sun') + ' Morning check-in</button>' : '') + (S.set.lastCloseDay === S.today ? '<span class="badge ok">Day closed</span>' : '') + '<button class="btn-text" data-act="close-day">' + ic('check') + ' Close the day</button></div>' +
      '<div class="hero-load"><div class="small muted">Still to do today<button class="btn-text hero-adj" data-act="day-limit" title="Temporarily adjust today\'s limit (e.g. light day)">' + (hasOv ? 'Adjusted' : 'Light day') + '</button></div><div class="hero-num' + (mins > lim ? ' danger' : '') + '">' + fmtMin(mins) + ' <span class="muted small" style="font-weight:400">of ' + fmtMin(lim) + ' limit</span></div>' +
      '<div class="bar thin"><div class="fill" style="width:' + clamp(Math.round(mins / Math.max(lim, 1) * 100), 0, 100) + '%' + (mins > lim ? ';background:var(--danger)' : '') + '"></div></div>' +
      (realMins > mins ? '<div class="muted hero-real">Realistic for you: ~<b>' + fmtMin(realMins) + '</b> (' + (Math.round(gAcc.ratio * 10) / 10) + '× your estimates)</div>' : '') + '</div></div>';
    html += followUpsTodayHtml();
    html += habitsTodayHtml();
    const impacts = todayImpactPreview();
    if (impacts.length) {
      const impStr = impacts.slice(0, 2).map(x => {
        if (x.reachesTarget) return '<b>' + h(x.title) + '</b> reaches its target';
        return '<b>' + h(x.title) + '</b> finishes ' + x.daysGained + ' day' + (x.daysGained === 1 ? '' : 's') + ' earlier (' + h(fmtDay(x.newProjDay, { month: 'short', day: 'numeric' })) + (x.improvedVerdict ? ', back on course' : '') + ')';
      }).join(' · ');
      html += '<div class="card impact-bar">' + ic('sparkles') + '<div class="small"><b>If you finish today\'s plan:</b> ' + impStr + '.</div></div>';
    }
    const lr = S.set.lastReviewDay;
    if (goalProjects().length && !tview().hide.review && (!lr || diffDays(lr, S.today) >= 7)) html += '<div class="card rv-line">' + ic('chart') + '<span class="spacer">Time for your weekly review' + (lr ? ' (last one ' + h(fmtDay(lr)) + ')' : '') + '.</span><button class="btn-primary" data-act="go-review">Review my week</button></div>';
    const ft = S.set.firstTask && S.set.firstTask.day === S.today ? S.unitById[S.set.firstTask.id] : null;
    if (ft && ft.open && !ft.arch) { const fp = ft.pid && projectById(ft.pid); html += '<div class="card start-card" style="--gc:' + h(ft.pid ? colorOf(ft.pid) : 'var(--pri)') + '"><div class="eyebrow">Start here</div><div class="row"><div class="spacer"><b style="font-size:1.08rem">' + h(ft.t.title) + '</b>' + (fp ? '<div class="small muted">' + h(fp.title) + (ft.min ? ' · ' + fmtMin(ft.min) : '') + '</div>' : '') + '</div><button class="btn-text" data-act="focus" data-id="' + h(ft.id) + '">' + ic('target') + ' Focus</button>' + (API.startTracking ? '<button class="btn-primary" data-act="track" data-id="' + h(ft.kind === 'parent' && ft.subs.find(x => !x.isDone) ? ft.subs.find(x => !x.isDone).id : ft.id) + '">' + ic('play') + ' Start timer</button>' : '') + '</div><div class="small muted" style="margin-top:6px">You picked this as your first task for today.</div></div>'; }
    const top = html; html = ''; let side = '';
    const tv = tview(), allRows = goalProjects().map(p => ({ p, st: status(p.id) }));
    const dlKey = x => x.st.g.deadline || '9999';
    const rows = allRows.filter(x => !x.st.g.completed && !x.st.g.paused).sort(
      tv.sort === 'deadline' ? (a, b) => (dlKey(a) < dlKey(b) ? -1 : dlKey(a) > dlKey(b) ? 1 : a.st.g.priority - b.st.g.priority)
        : tv.sort === 'progress' ? (a, b) => (a.st.pct - b.st.pct) || (a.st.g.priority - b.st.g.priority)
          : (a, b) => (a.st.g.priority - b.st.g.priority) || (dlKey(a) < dlKey(b) ? -1 : dlKey(a) > dlKey(b) ? 1 : 0));
    const doneRows = allRows.filter(x => x.st.g.completed), parkedRows = allRows.filter(x => x.st.g.paused && !x.st.g.completed);
    let dash = '';
    const dl = [];
    rows.forEach(x => {
      const g = x.st.g;
      g.milestones.forEach(m => { if (m.date && m.date >= S.today && !m.done) dl.push({ day: m.date, title: m.title, pid: x.p.id, goal: x.p.title, mid: m.id }); });
      if (g.deadline && g.deadline >= S.today && !g.milestones.some(m => m.date === g.deadline)) dl.push({ day: g.deadline, title: 'Final deadline', pid: x.p.id, goal: x.p.title });
    });
    dl.sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
    const dlShown = S.dlAll ? dl : dl.slice(0, 5);
    if (dl.length && !tv.hide.dl) dash += '<div class="sec-h">' + ic('clock') + ' Next deadlines</div><div class="dl-strip">' + dlShown.map(d => {
      const n = diffDays(S.today, d.day);
      return '<div class="dl' + (n <= 3 ? ' soon' : n <= 7 ? ' week' : '') + '" role="button" tabindex="0" data-act="open-goal" data-id="' + h(d.pid) + '" style="--gc:' + h(colorOf(d.pid)) + '">' +
        '<div class="dl-n">' + (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : 'in ' + n + ' days') + '</div>' +
        '<div class="dl-m"><b class="dl-t" title="' + h(d.title) + '">' + h(d.title) + '</b><div class="dl-g small muted">' + h(fmtDay(d.day)) + ' · ' + h(d.goal) + '</div></div>' +
        (d.mid ? '<button class="dl-ok" data-act="ms-done" data-pid="' + h(d.pid) + '" data-id="' + h(d.mid) + '" title="I reached this: tick it off" aria-label="Mark ' + h(d.title) + ' as reached">' + ic('check') + '</button>' : '') + '</div>';
    }).join('') + (dl.length > 5 ? '<button class="btn-text dl-more" data-act="dl-all">' + (S.dlAll ? 'Show fewer' : 'Show all ' + dl.length + ' deadlines') + '</button>' : '') + '</div>';
    const sortBtn = (k, label) => '<button class="chipf' + (tv.sort === k ? ' on' : '') + '" data-act="tv-sort" data-k="' + k + '">' + label + '</button>';
    dash += '<div class="sec-h">' + ic('chart') + ' My goals: progress and deadlines<span class="spacer"></span>' +
      (rows.length > 1 && !tv.hide.goals ? '<span class="sec-l">Sort by</span>' + sortBtn('priority', 'Priority') + sortBtn('deadline', 'Deadline') + sortBtn('progress', 'Least done') : '') +
      (!tv.hide.goals ? '<button class="chipf' + (tv.compact ? ' on' : '') + '" data-act="tv-compact" title="Smaller cards with less detail">Compact</button>' : '') +
      '<button class="chipf" data-act="tv-custom">' + ic('sliders') + ' Customize</button>' +
      '<button class="chipf" data-act="new-goal">' + ic('plus') + ' New goal</button></div>';
    if (rows.length && !tv.hide.goals) dash += '<div class="gd-grid' + (tv.compact ? ' compact' : '') + '">' + rows.map(x => {
      const st = x.st, g = st.g, ul = unitLabel(g), pid = h(x.p.id);
      const badge = st.reached ? '<span class="badge ok">Target reached</span>' : st.fc ? '<span class="badge fc-' + st.fc.v + '">' + FC_LABEL[st.fc.v] + '</span>' : '<span class="badge ' + (st.state === 'behind' ? 'behind' : st.state === 'tidy' ? 'tidy' : st.state === 'ok' ? 'ok' : 'none') + '">' + (st.state === 'behind' ? 'Behind' : st.state === 'tidy' ? 'Overdue' : st.state === 'ok' ? 'On track' : 'No forecast') + '</span>';
      const days = st.daysLeft == null ? 'No deadline' : st.daysLeft < 0 ? '<span class="danger">Deadline passed</span>' : st.daysLeft === 0 ? 'Due today' : st.daysLeft + ' day' + (st.daysLeft === 1 ? '' : 's') + ' left';
      const wp = st.weekTarget ? clamp(Math.round(st.weekVal / st.weekTarget * 100), 0, 100) : 0;
      const nx = st.next, nxId = nx ? (nx.kind === 'parent' && nx.subs.find(q => !q.isDone) ? nx.subs.find(q => !q.isDone).id : nx.id) : '';
      const nxDone = nx && !(nx.kind === 'parent' && nx.subs.some(q => !q.isDone));
      const qm = g.minDay || 15;
      return '<div class="card gd" role="button" tabindex="0" data-act="open-goal" data-id="' + pid + '" style="--gc:' + h(colorOf(x.p.id)) + '">' +
        '<div class="gd-top"><b class="gd-title">' + (g.icon ? '<span class="g-ic">' + h(g.icon) + '</span> ' : '') + h(x.p.title) + '</b>' + (g.priority === 1 ? '<span class="pri p1">High</span>' : '') + badge + '</div>' +
        '<div class="gd-big"><span class="gd-pct">' + st.pct + '%</span><span class="gd-days">' + days + (g.deadline ? '<small>' + h(fmtDay(g.deadline, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })) + '</small>' : '') + '</span></div>' +
        '<div class="bar"><div class="fill" style="width:' + st.pct + '%"></div>' + (st.expected != null ? '<div class="exp" style="left:' + st.expected + '%" title="Where you should be today"></div>' : '') + '</div>' +
        '<div class="gd-line"><b>' + fmtVal(g, st.value) + ' / ' + fmtVal(g, st.total) + ' ' + h(ul) + '</b><span class="muted gd-x">' + (st.expected != null ? 'should be at ' + st.expected + '% today' : '') + '</span></div>' +
        (st.weekTarget ? '<div class="gd-x"><div class="gd-line" style="margin-top:6px"><span class="muted">This week</span><b>' + fmtVal(g, st.weekVal) + ' / ' + fmtVal(g, st.weekTarget) + ' ' + h(ul) + (st.weekVal >= st.weekTarget ? ' ✓' : '') + '</b></div><div class="bar thin"><div class="fill" style="width:' + wp + '%"></div></div></div>' : '') +
        (st.fc && st.fc.v !== 'early' ? '<div class="small muted gd-x gd-fc">' + fcShort(st) + '</div>' : '') +
        (st.reached ? '<div class="gd-reached">' + ic('trophy') + ' You hit the target. Mark the goal as completed?</div>' : '') +
        '<div class="gd-next">' + (nx ? '<span class="gd-next-t" title="' + h(nx.t.title) + '"><span class="muted">Next:</span> ' + h(nx.t.title) + ' <span class="muted">· ' + h(nx.day === S.today ? 'today' : fmtDay(nx.day)) + '</span></span>' +
          (nxDone ? '<button class="btn-text" data-act="task-done" data-id="' + h(nx.id) + '" title="Mark this task as done" aria-label="Mark done: ' + h(nx.t.title) + '">' + ic('check') + '</button>' : '') +
          (API.startTracking ? '<button class="btn-text" data-act="track" data-id="' + h(nxId) + '" title="Start the timer on this task" aria-label="Start timer: ' + h(nx.t.title) + '">' + ic('play') + '</button>' : '')
          : '<span class="gd-next-t warn">Nothing scheduled</span><button class="btn-text" data-act="next-step" data-id="' + pid + '">Schedule</button>') + '</div>' +
        '<div class="gd-acts">' +
          '<button class="' + (st.reached ? 'btn-primary' : 'btn-text gd-done') + '" data-act="goal-done" data-id="' + pid + '">' + ic('trophy') + ' Goal completed</button>' +
          '<button class="btn-text" data-act="add-day" data-day="' + S.today + '" data-goal="' + pid + '">' + ic('plus') + ' Task</button>' +
          (g.measure.type === 'hours' ? '<button class="btn-text" data-act="quick-log" data-id="' + pid + '" data-m="' + qm + '" title="Quick-log ' + qm + ' minutes (rough-day minimum)">+' + qm + 'm</button><button class="btn-text" data-act="goal-log" data-id="' + pid + '" title="Add time you worked without the timer">' + ic('clock') + ' Log</button>' : '') +
          (g.measure.type === 'count' ? '<button class="btn-text" data-act="log" data-id="' + pid + '" data-n="1">+1 ' + h(ul) + '</button>' : '') +
          '<button class="btn-text gd-more" data-act="goal-menu" data-id="' + pid + '" title="More: deadline, priority, park, archive" aria-label="More options"><span class="gd-more-i">⋯</span></button></div></div>';
    }).join('') + '</div>';
    if (!tv.hide.done && (doneRows.length || parkedRows.length)) dash += '<div class="sec-h">' + ic('trophy') + ' Completed and parked goals</div><div class="ach">' +
      doneRows.map(x => '<span class="ach-i">' + ic('trophy') + '<b>' + h(x.p.title) + '</b>' + (x.st.g.completedOn ? '<span class="muted small">' + h(fmtDay(x.st.g.completedOn, { month: 'short', day: 'numeric' })) + '</span>' : '') + '<button class="btn-text" data-act="toggle-complete" data-id="' + h(x.p.id) + '">Reopen</button></span>').join('') +
      parkedRows.map(x => '<span class="ach-i"><span class="muted small">Parked</span><b>' + h(x.p.title) + '</b><button class="btn-text" data-act="toggle-park" data-id="' + h(x.p.id) + '">Resume</button></span>').join('') + '</div>';
    const noFc = rows.filter(x => !x.st.fc && !x.st.reached);
    if (noFc.length) side += '<div class="card section" style="margin-top:0;margin-bottom:12px"><div class="small">' + ic('alert') + ' No forecast yet for: <b>' + noFc.map(x => h(x.p.title)).join(', ') + '</b>. Open the goal and set a deadline and a target so I can tell you if you will make it.</div></div>';
    if (overdue.length) {
      html += '<div class="card alert-card" style="margin-bottom:16px"><div class="row"><h4 class="spacer">' + ic('clock') + ' Overdue (' + overdue.length + ')</h4>' +
        '<button class="btn-text" data-act="all-today">Move all to today</button><button class="btn-text" data-act="plan-overdue">Spread over this week</button></div>' +
        overdue.map(u => { const p = u.pid && projectById(u.pid); return '<div class="from">' + (p ? '<span class="dot" style="background:' + h(colorOf(u.pid)) + '"></span> ' + h(p.title) + ' · ' : '') + 'was ' + h(fmtDay(u.day)) + '</div>' + unitRow(u, u.pid ? goal(u.pid) : null, { today: true, overdue: true }); }).join('') + '</div>';
    }
    const openMovableToday = todayU.filter(u => u.open && !u.timed).length;
    html += '<div class="card"><div class="row"><h4 class="spacer" style="margin:0">Today' + (todayU.length ? ' · ' + doneN + '/' + todayU.length + ' done' : '') + '</h4>' +
      (openMovableToday >= 2 || mins > lim ? '<button class="btn-text" data-act="rescue-day" title="Trim today to what actually fits">' + ic('shield') + ' Rescue my day</button>' : '') +
      '<button class="btn-text" data-act="add-day" data-day="' + S.today + '">' + ic('plus') + ' Add task</button></div>';
    if (!todayU.length) html += '<div class="state muted" style="padding:20px">Nothing planned for today.' + (overdue.length ? ' Start with the overdue tasks above.' : ' Pick something from a goal below, or open the calendar.') + '</div>';
    else {
      const tm = u => u.t.dueWithTime || 0, nowTs = Date.now();
      const list = todayU.slice().sort((a, b) => (a.open === b.open ? 0 : a.open ? -1 : 1) || ((tm(a) || 9e15) - (tm(b) || 9e15)) || byDayThenCreated(a, b));
      const cur = list.find(u => u.open && tm(u) && tm(u) + Math.max(u.t.timeEstimate || 0, 15 * 60000) > nowTs);
      const drawTlRow = u => {
        const p = u.pid && projectById(u.pid), w = tm(u) ? new Date(tm(u)) : null, isNow = cur === u && tm(u) <= nowTs;
        return '<div class="tl-row' + (u.open ? '' : ' done') + (cur === u ? ' now' : '') + '" style="--gc:' + h(u.pid ? colorOf(u.pid) : '#757575') + '">' +
          '<div class="tl-time">' + (w ? pad(w.getHours()) + ':' + pad(w.getMinutes()) : '<small style="padding-top:3px">any time</small>') + (cur === u ? '<span class="tl-now">' + (isNow ? 'now' : 'next') + '</span>' : '') + '</div>' +
          '<div class="tl-body">' + unitRow(u, u.pid ? goal(u.pid) : null, { today: true }) + '<div class="tl-goal">' + h(p ? p.title : 'No goal') + '</div></div></div>';
      };
      const openUntimed = list.filter(u => u.open && !tm(u));
      const hasEnergy = openUntimed.some(u => { const en = energyOf(u.pid, u.id); return en === 'high' || en === 'low'; });
      if (hasEnergy) {
        const openTimed = list.filter(u => u.open && tm(u));
        const doneList = list.filter(u => !u.open);
        if (openTimed.length) {
          html += '<div class="tl-slot">' + ic('clock') + ' Fixed times</div>' + openTimed.map(drawTlRow).join('');
        }
        const slots = PEAK_ORDER[S.set.peakFocus || 'morning'] || PEAK_ORDER.morning;
        slots.forEach(sl => {
          const items = openUntimed.filter(u => (energyOf(u.pid, u.id) || 'med') === sl.k);
          if (items.length) html += '<div class="tl-slot" data-slot="' + sl.slot + '">' + h(sl.label) + '</div>' + items.map(drawTlRow).join('');
        });
        if (doneList.length) {
          html += '<div class="tl-slot">Completed</div>' + doneList.map(drawTlRow).join('');
        }
      } else {
        list.forEach(u => { html += drawTlRow(u); });
      }
    }
    html += '</div>';
    const weekly = rows.filter(x => x.st.g.measure.type === 'count');
    if (weekly.length) side += '<div class="card section" style="margin-top:0"><h4>Count this week</h4>' + weekly.map(x => {
      const g = x.st.g, wp = x.st.weekTarget ? clamp(Math.round(x.st.weekVal / x.st.weekTarget * 100), 0, 100) : 0;
      return '<div style="margin-bottom:12px"><div class="row"><span class="dot" style="background:' + h(colorOf(x.p.id)) + '"></span><b class="spacer">' + h(x.p.title) + '</b>' +
        '<span class="small muted">' + fmtVal(g, x.st.weekVal) + (x.st.weekTarget ? ' / ' + fmtVal(g, x.st.weekTarget) : '') + ' ' + h(unitLabel(g)) + (x.st.weekTarget && x.st.weekVal >= x.st.weekTarget ? ' ✓' : '') + '</span>' + countBtns(x.p.id, g) + '</div>' +
        (x.st.weekTarget ? '<div class="bar thin" style="--gc:' + h(colorOf(x.p.id)) + '"><div class="fill" style="width:' + wp + '%"></div></div>' : '') + '</div>';
    }).join('') + '</div>';
    const stalled = rows.filter(x => x.st.stalled && !x.st.reached);
    if (stalled.length) side += '<div class="card section"><h4>Goals with nothing planned this week</h4>' + stalled.map(x =>
      '<div class="row" style="padding:4px 0"><span class="dot" style="background:' + h(colorOf(x.p.id)) + '"></span><span class="spacer">' + h(x.p.title) + '</span><button class="btn-text" data-act="next-step" data-id="' + h(x.p.id) + '">Schedule next step</button></div>').join('') + '</div>';
    if (!goalProjects().length) side = '<div class="card welcome-side"><div class="eyebrow">Start here</div><h3 style="margin:2px 0 6px">Add your first goal</h3><p class="small muted" style="margin:0 0 12px">Then this side shows, with real numbers, whether you will reach it.</p>' + templatesHtml() + '</div>';
    view.innerHTML = top + '<div class="td-grid"><div class="td-left"><div class="sec-h">' + ic('check') + ' Today\'s plan</div>' + html + side + '</div><div class="td-right">' + dash + '</div></div>';
  }
