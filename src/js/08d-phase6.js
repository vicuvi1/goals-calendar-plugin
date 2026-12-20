  // ---------- Phase 6: What-If Simulator, Ctrl+K Command Bar, Time-Blocked Week View, Monthly Report Card ----------
  function simulateWhatIf(pid, perWeek, breakDays) {
    const st = status(pid), g = st.g;
    const rem = Math.max(0, st.total - st.value);
    const off = Math.max(0, Math.round(+breakDays || 0));
    const pw = Math.max(0, +perWeek || 0);
    if (rem <= 0) return { rem: 0, projDay: S.today, days: 0, late: g.deadline ? diffDays(g.deadline, S.today) : null, onTime: true };
    if (pw <= 0) return { rem, projDay: null, days: null, late: null, onTime: false };
    const days = Math.min(3650, Math.ceil(rem / (pw / 7)) + off);
    const projDay = addDays(S.today, days);
    const late = g.deadline ? diffDays(g.deadline, projDay) : null;
    return { rem, projDay, days, late, onTime: late == null ? true : late <= 0 };
  }

  function whatIfDialog(pid) {
    const p = projectById(pid), st = status(pid), g = st.g;
    if (!p || !st.total || st.value >= st.total) { toast('Set a target on this goal first to run What-If simulations.'); return; }
    const ul = unitLabel(g), r1 = x => Math.round(x * 10) / 10;
    const baseRate = Math.max(0.5, r1((st.fc && st.fc.perWeek > 0) ? st.fc.perWeek : (st.weekTarget || st.need || 3)));
    const maxRate = Math.max(20, Math.ceil(Math.max(baseRate, st.need || 5) * 2.5));
    let simRate = baseRate, simOff = 0;

    const drawResult = () => {
      const res = simulateWhatIf(pid, simRate, simOff);
      if (!res.projDay) return '<div class="fc no"><div class="fc-h">No finish date</div><div>Increase weekly pace above 0 to finish.</div></div>';
      const cls = res.onTime ? 'yes' : 'risk';
      const rel = res.late == null ? '' : res.late < 0 ? ', <b>' + (-res.late) + ' day' + (res.late === -1 ? '' : 's') + ' early</b>' : res.late === 0 ? ', <b>right on deadline</b>' : ', <b>' + res.late + ' day' + (res.late === 1 ? '' : 's') + ' late</b>';
      return '<div class="fc ' + cls + '"><div class="fc-h">' + ic(res.onTime ? 'check' : 'alert') + ' Projected finish: ' + h(fmtDay(res.projDay, { month: 'short', day: 'numeric', year: 'numeric' })) + '</div>' +
        '<div>At <b>' + r1(simRate) + ' ' + h(ul) + '/week</b>' + (simOff ? ' with <b>' + simOff + ' day' + (simOff === 1 ? '' : 's') + ' off</b>' : '') + ', you finish in <b>' + res.days + ' days</b>' + rel + '.</div></div>';
    };

    openModal('<h3>' + ic('sliders') + ' What-If simulator: ' + h(p.title) + '</h3>' +
      '<p class="small muted" style="margin-top:0">Test changes before committing. Remaining: <b>' + fmtVal(g, Math.max(0, st.total - st.value)) + ' ' + h(ul) + '</b>' + (g.deadline ? ' · current deadline ' + h(fmtDay(g.deadline)) : '') + '.</p>' +
      '<label class="f">Weekly pace: <b id="wi-rate-lbl">' + r1(simRate) + ' ' + h(ul) + '/week</b><input type="range" id="wi-rate" min="0.5" max="' + maxRate + '" step="0.5" value="' + simRate + '" /></label>' +
      '<label class="f">Time off / break: <b id="wi-off-lbl">0 days</b><input type="range" id="wi-off" min="0" max="28" step="1" value="0" /></label>' +
      '<div id="wi-res">' + drawResult() + '</div>' +
      '<div class="btns"><button class="btn-primary" data-wi-wk>Set weekly target</button>' +
      '<button class="btn-text" data-wi-dl>Move deadline to this date</button><span class="spacer"></span><button class="btn-text" data-x>Close</button></div>', m => {
      const rIn = m.querySelector('#wi-rate'), oIn = m.querySelector('#wi-off');
      const upd = () => {
        simRate = parseFloat(rIn.value) || 0.5;
        simOff = parseInt(oIn.value, 10) || 0;
        m.querySelector('#wi-rate-lbl').textContent = r1(simRate) + ' ' + ul + '/week';
        m.querySelector('#wi-off-lbl').textContent = simOff + ' day' + (simOff === 1 ? '' : 's');
        m.querySelector('#wi-res').innerHTML = drawResult();
      };
      rIn.oninput = upd; oIn.oninput = upd;
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-wi-wk]').onclick = async () => {
        const oldW = g.measure.weekly;
        g.measure.weekly = r1(simRate);
        closeModal();
        if (await saveGoal(pid)) {
          render();
          toast('Weekly target set to ' + g.measure.weekly + ' ' + ul + '.', { label: 'Undo', fn: async () => { g.measure.weekly = oldW; if (await saveGoal(pid)) render(); } });
        }
      };
      m.querySelector('[data-wi-dl]').onclick = async () => {
        const res = simulateWhatIf(pid, simRate, simOff);
        if (!res.projDay) return;
        const oldDl = g.deadline;
        g.deadline = res.projDay;
        closeModal();
        if (await saveGoal(pid)) {
          render();
          toast('Deadline moved to ' + fmtDay(res.projDay) + '.', { label: 'Undo', fn: async () => { g.deadline = oldDl; if (await saveGoal(pid)) render(); } });
        }
      };
    });
  }

  // Natural-language parser for Ctrl+K quick command bar
  function parseCommandInput(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    const matchGoal = q => {
      const needle = String(q || '').trim().toLowerCase();
      if (!needle) return null;
      return goalProjects().find(p => p.title.toLowerCase().includes(needle)) || null;
    };
    // "log 30m spanish" or "log 1.5h spanish"
    const lm = /^log\s+(\d+(?:[.,]\d+)?)\s*(m|min|mins|h|hr|hrs)\s+(.+)$/i.exec(s);
    if (lm) {
      const mins = Math.max(5, Math.round(parseFloat(lm[1].replace(',', '.')) * (/^h/i.test(lm[2]) ? 60 : 1)));
      const proj = matchGoal(lm[3]);
      if (proj) return { kind: 'log', mins, pid: proj.id, title: proj.title };
    }
    // "add Mock exam 90m tomorrow #spanish"
    const am = /^add\s+(.+)$/i.exec(s);
    if (am) {
      let rest = am[1].trim(), pid = null, dueDay = null, mins = 0;
      const hm = /#([\w-]+)/.exec(rest);
      if (hm) {
        const proj = matchGoal(hm[1]);
        if (proj) pid = proj.id;
        rest = rest.replace(hm[0], '').trim();
      }
      if (/\btomorrow\b/i.test(rest)) { dueDay = addDays(S.today, 1); rest = rest.replace(/\btomorrow\b/i, '').trim(); }
      else if (/\btoday\b/i.test(rest)) { dueDay = S.today; rest = rest.replace(/\btoday\b/i, '').trim(); }
      else if (/\bnext week\b/i.test(rest)) { dueDay = addDays(S.today, 7); rest = rest.replace(/\bnext week\b/i, '').trim(); }
      else {
        const dm = /\b(\d{4}-\d{2}-\d{2})\b/.exec(rest);
        if (dm && validDay(dm[1])) { dueDay = dm[1]; rest = rest.replace(dm[0], '').trim(); }
      }
      const tm = /\b(\d+(?:[.,]\d+)?)\s*(m|min|mins|h|hr|hrs)\b/i.exec(rest);
      if (tm) {
        mins = Math.round(parseFloat(tm[1].replace(',', '.')) * (/^h/i.test(tm[2]) ? 60 : 1));
        rest = rest.replace(tm[0], '').trim();
      }
      rest = rest.replace(/\s+/g, ' ').trim();
      if (rest) return { kind: 'add', title: rest, pid, dueDay, mins };
    }
    return null;
  }

  function openCommandBar() {
    const items = [
      { id: 'act:plan-all', label: 'Plan my week (across all goals)', hint: 'Auto-planner', run: () => planAllGoals() },
      { id: 'act:morning', label: 'Morning check-in', hint: 'Today ritual', run: () => morningCheckInDialog() },
      { id: 'act:light', label: 'Light day (change today\'s limit)', hint: 'Today', run: () => dayLimitDialog() },
      { id: 'act:rescue', label: 'Rescue my day', hint: 'Trim today', run: () => rescueDayDialog() },
      { id: 'act:close', label: 'Close the day', hint: 'Evening ritual', run: () => closeDayDialog() },
      { id: 'act:shield', label: 'Streak shield', hint: 'Protect rest day', run: () => shieldDialog() },
      { id: 'act:report', label: 'Monthly report card', hint: 'Summary', run: () => monthlyReportDialog() },
      { id: 'act:aichat', label: 'AI Coach (live chat & Q&A)', hint: 'AI', run: () => aiChatDialog() },
      { id: 'act:aireview', label: 'AI Weekly Review brief', hint: 'AI', run: () => weeklyAiDialog() },
      { id: 'act:habits', label: 'Daily habits (manage & streaks)', hint: 'Habits', run: () => habitsDialog() },
      { id: 'act:blueprints', label: 'Starter blueprints (full goal plans)', hint: 'Create', run: () => blueprintsDialog() },
      { id: 'act:ics', label: 'Export to Google / Apple Calendar (.ics)', hint: 'Calendar', run: () => icsExportDialog() },
      { id: 'act:sync', label: 'Phone <-> PC Cloud Sync', hint: 'Sync', run: () => cloudSyncDialog() },
      { id: 'act:new', label: 'New goal', hint: 'Create', run: () => newGoalDialog() },
      { id: 'tab:today', label: 'Go to Today', hint: 'Tab', run: () => { S.tab = 'today'; S.openGoalId = null; render(); } },
      { id: 'tab:goals', label: 'Go to Goals', hint: 'Tab', run: () => { S.tab = 'goals'; S.openGoalId = null; render(); } },
      { id: 'tab:calendar', label: 'Go to Calendar', hint: 'Tab', run: () => { S.tab = 'calendar'; S.openGoalId = null; render(); } },
      { id: 'tab:year', label: 'Go to Year', hint: 'Tab', run: () => { S.tab = 'year'; S.openGoalId = null; render(); } },
      { id: 'tab:review', label: 'Go to Week review', hint: 'Tab', run: () => { S.tab = 'review'; S.openGoalId = null; render(); } },
      { id: 'tab:settings', label: 'Go to Settings', hint: 'Tab', run: () => { S.tab = 'settings'; S.openGoalId = null; render(); } },
    ];
    goalProjects().forEach(p => {
      items.push({ id: 'goal:' + p.id, label: 'Open goal: ' + p.title, hint: 'Goal', run: () => { S.tab = 'goals'; S.openGoalId = p.id; render(); } });
    });

    openModal('<h3>' + ic('search') + ' Quick command</h3>' +
      '<input type="text" id="cmd-in" class="cmd-in" placeholder="Jump, or type: add Mock exam 90m tomorrow #spanish · log 30m spanish" autofocus />' +
      '<div id="cmd-list" class="cmd-list"></div>' +
      '<div class="small muted" style="margin-top:8px">Tip: use <b>&uarr;/&darr;</b> and <b>Enter</b> to run, or <b>Esc</b> to close.</div>', m => {
      const inp = m.querySelector('#cmd-in'), listEl = m.querySelector('#cmd-list');
      let currentRunners = [], selIdx = 0;
      const highlight = () => {
        listEl.querySelectorAll('[data-ci]').forEach(b => b.classList.toggle('on', +b.dataset.ci === selIdx));
      };
      const draw = () => {
        const q = inp.value.trim(), ql = q.toLowerCase();
        const parsed = parseCommandInput(q);
        currentRunners = []; selIdx = 0;
        let html = '';
        if (parsed && parsed.kind === 'log') {
          currentRunners.push(async () => { closeModal(); await quickLogGoal(parsed.pid, parsed.mins); });
          html += '<button type="button" class="cmd-row on" data-ci="0">' + ic('clock') + '<span>Log <b>' + fmtMin(parsed.mins) + '</b> on <b>' + h(parsed.title) + '</b></span><span class="spacer"></span><span class="small muted">Enter</span></button>';
        } else if (parsed && parsed.kind === 'add') {
          const pn = parsed.pid && projectById(parsed.pid) ? projectById(parsed.pid).title : 'Inbox';
          currentRunners.push(async () => {
            closeModal();
            if (await createTask({ title: parsed.title, projectId: parsed.pid, minutes: parsed.mins, dueDay: parsed.dueDay })) {
              toast('Added "' + parsed.title + '" to ' + pn + (parsed.dueDay ? ' (' + fmtDay(parsed.dueDay) + ')' : '') + '.');
            }
          });
          html += '<button type="button" class="cmd-row on" data-ci="0">' + ic('plus') + '<span>Add "<b>' + h(parsed.title) + '</b>" · ' + h(pn) + (parsed.mins ? ' · ' + fmtMin(parsed.mins) : '') + (parsed.dueDay ? ' · ' + h(fmtDay(parsed.dueDay)) : '') + '</span><span class="spacer"></span><span class="small muted">Enter</span></button>';
        }
        const matched = items.filter(it => !ql || it.label.toLowerCase().includes(ql) || it.hint.toLowerCase().includes(ql)).slice(0, 8);
        matched.forEach(it => {
          const idx = currentRunners.length;
          currentRunners.push(() => { closeModal(); it.run(); });
          html += '<button type="button" class="cmd-row' + (idx === 0 ? ' on' : '') + '" data-ci="' + idx + '"><span>' + h(it.label) + '</span><span class="spacer"></span><span class="small muted">' + h(it.hint) + '</span></button>';
        });
        if (!html) html = '<div class="small muted" style="padding:10px">No match. Try "add Read ch 4 45m tomorrow" or "log 30m spanish".</div>';
        listEl.innerHTML = html;
        listEl.querySelectorAll('[data-ci]').forEach(b => { b.onclick = () => { const fn = currentRunners[+b.dataset.ci]; if (fn) fn(); }; });
      };
      inp.oninput = draw;
      inp.onkeydown = e => {
        if (e.key === 'ArrowDown' && currentRunners.length) { e.preventDefault(); selIdx = (selIdx + 1) % currentRunners.length; highlight(); }
        else if (e.key === 'ArrowUp' && currentRunners.length) { e.preventDefault(); selIdx = (selIdx - 1 + currentRunners.length) % currentRunners.length; highlight(); }
        else if (e.key === 'Enter' && currentRunners[selIdx]) { e.preventDefault(); currentRunners[selIdx](); }
      };
      draw();
    });
  }

  // Time-blocked 7-day Hours view helper used by renderCalendar() when S.calMode === 'timeweek'
  function renderTimeWeekGrid(days, by, mk) {
    const hours = [];
    for (let hh = 8; hh <= 21; hh++) hours.push(hh);
    const slotLabel = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };
    const dayCols = days.map(d => {
      const items = (by[d] || []).slice();
      const timed = items.filter(u => u.t.dueWithTime);
      const untimed = items.filter(u => !u.t.dueWithTime);
      const mins = items.filter(u => u.open).reduce((a, u) => a + u.min, 0);
      const repMin = repeatMinutesOn(d);
      const reps = d > S.today ? (S.repeatCfgs || []).filter(cfg => cfg && cfg.id && repeatOccursOn(cfg, d)) : [];
      let col = '<div class="tw-col' + (d === S.today ? ' today' : '') + (mins + repMin > limitFor(d) ? ' over' : '') + '" data-day="' + d + '">' +
        '<div class="tw-head" role="button" tabindex="0" data-act="add-day" data-day="' + d + '"><b>' + h(fmtDay(d, { weekday: 'short', day: 'numeric' })) + '</b>' +
        '<span class="small ' + (mins + repMin > limitFor(d) ? 'danger' : 'muted') + '">' + fmtMin(mins + repMin) + '</span></div>' +
        '<div class="tw-any">' +
          (mk[d] || []).map(m => '<div class="marker" style="color:' + h(m.color) + '">' + ic(m.k === 'd' ? 'flag' : 'milestone') + ' ' + h(m.title) + '</div>').join('') +
          untimed.map(u => chipHtml(u, d, false)).join('') +
          reps.map(r => '<div class="rep-ghost" title="Repeating study block">' + ic('repeat') + ' ' + h(r.title || 'Repeating') + ' · ' + fmtMin((r.defaultEstimate || 0) / 60000) + '</div>').join('') +
        '</div><div class="tw-slots">';
      hours.forEach(hh => {
        const atH = timed.filter(u => new Date(u.t.dueWithTime).getHours() === hh);
        col += '<div class="tw-cell" data-hour="' + hh + '">' + atH.map(u => chipHtml(u, d, false)).join('') + '</div>';
      });
      return col + '</div></div>';
    }).join('');
    const ruler = '<div class="tw-ruler"><div class="tw-head"></div><div class="tw-any small muted">Any time</div><div class="tw-slots">' +
      hours.map(hh => '<div class="tw-cell tw-hlbl">' + pad(hh) + ':00</div>').join('') + '</div></div>';
    return '<div class="tw-scroll"><div class="tw-grid">' + ruler + dayCols + '</div></div>';
  }

  // Monthly Report Card pure summary + modal
  function monthlyReportData(ym) {
    ym = ym || S.today.slice(0, 7);
    const y = +ym.slice(0, 4), mo = +ym.slice(5, 7);
    const a = ym + '-01', b = localDay(new Date(y, mo, 0));
    const wdHours = [0, 0, 0, 0, 0, 0, 0];
    let totHours = 0, totDone = 0, msHit = 0;
    const rows = goalProjects().map(p => {
      const g = goal(p.id), st = status(p.id), ls = S.leaves[p.id] || [];
      let ms = 0;
      ls.forEach(t => {
        const o = t.timeSpentOnDay || {};
        Object.keys(o).forEach(d => {
          if (d >= a && d <= b && typeof o[d] === 'number' && o[d] > 0) {
            ms += o[d];
            wdHours[parseDay(d).getDay()] += o[d] / 3600000;
          }
        });
      });
      const hrs = Math.round((ms / 3600000) * 10) / 10;
      const doneN = ls.filter(t => t.isDone && t.doneOn && logicalDay(t.doneOn) >= a && logicalDay(t.doneOn) <= b).length;
      const countN = g.measure.type === 'count' ? valueIn(p.id, a, b) : 0;
      const reachedMs = (g.milestones || []).filter(m => m.done && m.done >= a && m.done <= b).length;
      totHours += hrs; totDone += doneN; msHit += reachedMs;
      return { pid: p.id, title: p.title, color: colorOf(p.id), hrs, doneN, countN, unit: unitLabel(g), pct: st.pct, state: st.state, overdue: st.overdueCount };
    });
    const bestIdx = wdHours.reduce((bi, v, i) => v > wdHours[bi] ? i : bi, 0);
    const bestDay = wdHours[bestIdx] > 0 ? { name: fmtDay(addDays('2024-01-07', bestIdx), { weekday: 'long' }), hours: Math.round(wdHours[bestIdx] * 10) / 10 } : null;
    const bottleneck = rows.filter(r => r.state === 'behind' || r.overdue > 0).sort((x, y) => (y.overdue - x.overdue) || (x.pct - y.pct))[0] || null;
    const label = new Date(y, mo - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    return { ym, label, totHours: Math.round(totHours * 10) / 10, totDone, msHit, bestDay, bottleneck, rows };
  }

  function monthlyReportDialog(ym) {
    ym = ym || S.today.slice(0, 7);
    const shiftYm = (s, delta) => localDay(new Date(+s.slice(0, 4), +s.slice(5, 7) - 1 + delta, 1)).slice(0, 7);
    const r = monthlyReportData(ym);
    const md = '# Monthly Report — ' + r.label + '\n\n- Hours tracked: ' + r.totHours + ' h\n- Tasks done: ' + r.totDone + '\n- Milestones reached: ' + r.msHit +
      (r.bestDay ? '\n- Best focus day: ' + r.bestDay.name + ' (' + r.bestDay.hours + ' h)' : '') + '\n\n' +
      r.rows.map(x => '- **' + x.title + '**: ' + x.pct + '% overall · ' + x.hrs + ' h · ' + x.doneN + ' tasks' + (x.countN ? ' · ' + x.countN + ' ' + x.unit : '')).join('\n');
    openModal('<div class="row" style="margin-bottom:8px"><button class="btn-text ib" data-mr-prev aria-label="Previous month">' + ic('left') + '</button>' +
      '<h3 class="spacer" style="margin:0;text-align:center">' + h(r.label) + '</h3>' +
      '<button class="btn-text ib" data-mr-next aria-label="Next month">' + ic('right') + '</button></div>' +
      '<div class="funnel" style="grid-template-columns:repeat(3,1fr);margin-bottom:12px">' +
        '<div class="fn-s"><b>' + r.totHours + 'h</b><span>Tracked</span></div>' +
        '<div class="fn-s"><b>' + r.totDone + '</b><span>Tasks done</span></div>' +
        '<div class="fn-s ok"><b>' + r.msHit + '</b><span>Milestones hit</span></div></div>' +
      (r.bestDay ? '<div class="small muted" style="margin-bottom:8px">Best focus day: <b>' + h(r.bestDay.name) + 's</b> (' + r.bestDay.hours + ' h total)</div>' : '') +
      (r.bottleneck ? '<div class="small warn" style="margin-bottom:10px">' + ic('alert') + ' Needs attention: <b>' + h(r.bottleneck.title) + '</b> (' + r.bottleneck.pct + '%' + (r.bottleneck.overdue ? ', ' + r.bottleneck.overdue + ' overdue' : '') + ')</div>' : '') +
      '<div class="job-list">' + (r.rows.length ? r.rows.map(x =>
        '<div class="job-row"><span class="dot" style="background:' + h(x.color) + '"></span><span class="spacer"><b>' + h(x.title) + '</b> <span class="small muted">· ' + x.pct + '%</span></span>' +
        '<span class="small">' + x.hrs + 'h · ' + x.doneN + ' done' + (x.countN ? ' · ' + x.countN + ' ' + h(x.unit) : '') + '</span></div>').join('') : '<div class="small muted">No goals yet.</div>') + '</div>' +
      '<div class="btns"><button class="btn-text" data-mr-copy>' + ic('list') + ' Copy summary</button><span class="spacer"></span><button class="btn-primary" data-x>Close</button></div>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-mr-prev]').onclick = () => monthlyReportDialog(shiftYm(ym, -1));
      m.querySelector('[data-mr-next]').onclick = () => monthlyReportDialog(shiftYm(ym, 1));
      m.querySelector('[data-mr-copy]').onclick = async () => {
        const ok = await copyText(md);
        toast(ok ? 'Monthly report copied to clipboard.' : 'Could not copy automatically.');
      };
    });
  }
