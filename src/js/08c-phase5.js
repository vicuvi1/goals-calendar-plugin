  // ---------- Phase 5: Guided Focus Mode, Morning Check-In, Rescue My Day, Procrastination Detector ----------
  function postponeCount(tid) { return (S.set.postponeCounts && S.set.postponeCounts[tid]) || 0; }

  function focusTask(id) {
    const u = S.unitById[id] || (S.idx[id] ? { id, t: S.idx[id], pid: projectOf(S.idx[id]), min: remMin(S.idx[id]), open: !S.idx[id].isDone, arch: !!S.idx[id]._arch, kind: 'leaf', subs: [] } : null);
    if (!u || u.arch) { toast('This task cannot be opened in Focus mode.'); return; }
    const t = u.t, p = u.pid ? projectById(u.pid) : null, g = u.pid ? goal(u.pid) : null;
    const targetId = (u.kind === 'parent' && u.subs.find(s => !s.isDone)) ? u.subs.find(s => !s.isDone).id : u.id;
    let workMin = Math.max(5, Math.min(180, Math.round(u.min || 25)));
    let breakMin = 5;
    let leftSec = workMin * 60, elapsedSec = 0, running = true, onBreak = false, round = 1, timer = null;
    let presetKey = 'auto';
    const fmtClock = sec => { sec = Math.max(0, Math.floor(sec)); const mm = Math.floor(sec / 60), ss = sec % 60; return pad(mm) + ':' + pad(ss); };

    openModal('<div class="focus-wrap" style="--gc:' + h(u.pid ? colorOf(u.pid) : 'var(--pri)') + '">' +
      '<div class="row"><span class="eyebrow" style="margin:0">' + ic('target') + ' Focus on ONE thing</span><span class="chip-tag" id="fc-round">Round 1</span><span class="spacer"></span><button class="btn-text" data-fx-exit>Exit focus</button></div>' +
      (p ? '<div class="focus-goal"><span class="dot" style="background:' + h(colorOf(u.pid)) + '"></span><b>' + h(p.title) + '</b>' + (g && g.why ? ' <span class="muted">· ' + h(g.why) + '</span>' : '') + '</div>' : '') +
      '<h2 class="focus-title">' + h(t.title) + '</h2>' +
      '<div class="fc-bar" role="group" aria-label="Pomodoro presets">' +
        '<button type="button" class="chipf on" data-fx-pre="auto">Task (' + workMin + 'm)</button>' +
        '<button type="button" class="chipf" data-fx-pre="25-5">25 / 5</button>' +
        '<button type="button" class="chipf" data-fx-pre="50-10">50 / 10</button>' +
        '<button type="button" class="chipf" data-fx-pre="90-20">90 / 20</button></div>' +
      '<div class="focus-clock" id="fc-clock">' + fmtClock(leftSec) + '</div>' +
      '<div class="small muted" id="fc-sub" style="text-align:center;margin-bottom:12px">Session running · stay with just this one step</div>' +
      '<div class="btns" style="justify-content:center;margin-top:0">' +
        '<button class="btn-text" data-fx-toggle>Pause</button>' +
        '<button class="btn-text" data-fx-plus5>+5 min</button>' +
        '<button class="btn-text" data-fx-break id="fc-brk-btn">5m break</button>' +
        (API.startTracking ? '<button class="btn-text" data-fx-app>' + ic('play') + ' App timer</button>' : '') + '</div>' +
      '<div class="fc-sound" role="group" aria-label="Ambient focus sound"><span class="small muted">' + ic('volume') + ' Sound</span>' +
        '<button type="button" class="chipf on" data-fx-snd="off">Off</button>' +
        '<button type="button" class="chipf" data-fx-snd="rain">Soft rain</button>' +
        '<button type="button" class="chipf" data-fx-snd="warm">Warm focus</button>' +
        '<button type="button" class="chipf" data-fx-snd="hum">Calm hum</button></div>' +
      '<form id="fc-dump-form" class="focus-dump"><input type="text" id="fc-dump" placeholder="Distracting thought? Park it in Inbox without leaving…" aria-label="Park distracting thought in Inbox" /><button class="btn-text" type="submit">Park</button></form>' +
      (u.pid ? '<form id="fc-note-form" class="focus-dump" style="margin-top:8px"><input type="text" id="fc-note" placeholder="What tripped you up? Save a 1-line note to ' + h(p ? p.title : 'this goal') + '…" aria-label="Study note or mistake to remember" /><button class="btn-text" type="submit">Save note</button></form>' : '') +
      '<div class="small muted" id="fc-dumped" role="status" style="min-height:18px;margin-top:4px"></div>' +
      '<div class="btns" style="margin-top:14px">' +
        '<button class="btn-primary" data-fx-done>' + ic('check') + ' Mark done &amp; log time</button>' +
        '<button class="btn-text" data-fx-log15>' + ic('clock') + ' Log +15m</button>' +
        '<span class="spacer"></span><button class="btn-text" data-fx-exit2>Stop</button></div></div>', m => {
      const modalEl = m.closest ? m.closest('.modal') : m;
      if (modalEl) modalEl.classList.add('focus-modal');
      const clk = m.querySelector('#fc-clock'), sub = m.querySelector('#fc-sub'), tog = m.querySelector('[data-fx-toggle]');
      const rndEl = m.querySelector('#fc-round'), brkBtn = m.querySelector('#fc-brk-btn'), statusEl = m.querySelector('#fc-dumped');
      const autoMin = workMin;
      const drawClock = () => {
        clk.textContent = fmtClock(leftSec);
        rndEl.textContent = onBreak ? 'Break (' + breakMin + 'm)' : 'Round ' + round;
        brkBtn.textContent = onBreak ? 'Back to work' : breakMin + 'm break';
        sub.textContent = onBreak ? (running ? 'Break timer — stretch, breathe, look away from the screen' : 'Break paused')
          : (running ? 'Elapsed: ' + Math.floor(elapsedSec / 60) + 'm · stay with just this one step' : 'Paused (' + Math.floor(elapsedSec / 60) + 'm elapsed)');
        tog.textContent = running ? 'Pause' : 'Resume';
      };
      timer = setInterval(async () => {
        if (!running) return;
        if (leftSec > 0) leftSec--;
        if (!onBreak) elapsedSec++;
        if (leftSec === 0) {
          if (!onBreak) {
            const mins = Math.round(elapsedSec / 60);
            if (mins >= 1) { await logTime(targetId, mins); elapsedSec = 0; }
            onBreak = true; leftSec = breakMin * 60;
            statusEl.textContent = 'Round ' + round + ' complete! Take a ' + breakMin + '-minute break.';
          } else {
            onBreak = false; round++; leftSec = workMin * 60;
            statusEl.textContent = 'Break over — starting Round ' + round + '.';
          }
        }
        drawClock();
      }, 1000);
      m.querySelectorAll('[data-fx-pre]').forEach(b => {
        b.onclick = () => {
          presetKey = b.dataset.fxPre;
          m.querySelectorAll('[data-fx-pre]').forEach(x => x.classList.toggle('on', x === b));
          if (presetKey === 'auto') { workMin = autoMin; breakMin = 5; }
          else { const sp = presetKey.split('-'); workMin = +sp[0] || 25; breakMin = +sp[1] || 5; }
          onBreak = false; leftSec = workMin * 60; drawClock();
        };
      });
      m.querySelectorAll('[data-fx-snd]').forEach(b => {
        b.onclick = () => {
          const mode = b.dataset.fxSnd;
          m.querySelectorAll('[data-fx-snd]').forEach(x => x.classList.toggle('on', x === b));
          if (typeof FocusAudio !== 'undefined') FocusAudio.start(mode);
          statusEl.textContent = mode === 'off' ? 'Focus sound muted.' : 'Playing ' + b.textContent + ' (offline).';
        };
      });
      tog.onclick = () => { running = !running; drawClock(); };
      m.querySelector('[data-fx-plus5]').onclick = () => { leftSec += 300; drawClock(); };
      brkBtn.onclick = async () => {
        const mins = Math.round(elapsedSec / 60);
        if (!onBreak && mins >= 1) { await logTime(targetId, mins); elapsedSec = 0; }
        onBreak = !onBreak;
        if (!onBreak) round++;
        leftSec = (onBreak ? breakMin : workMin) * 60;
        running = true; drawClock();
      };
      const appBtn = m.querySelector('[data-fx-app]');
      if (appBtn) appBtn.onclick = () => track(targetId);
      m.querySelector('#fc-dump-form').onsubmit = async e => {
        e.preventDefault();
        const inp = m.querySelector('#fc-dump'), val = inp.value.trim(); if (!val) return;
        inp.value = '';
        await createTask({ title: val, projectId: null, dueDay: null, quiet: true });
        statusEl.textContent = 'Parked "' + val + '" in Inbox — back to focus.';
      };
      const saveSessionNote = async () => {
        const ni = m.querySelector('#fc-note');
        const txt = ni ? ni.value.trim() : '';
        if (!txt || !u.pid) return false;
        ni.value = '';
        await addGoalNote(u.pid, txt, t.title);
        return true;
      };
      const nf = m.querySelector('#fc-note-form');
      if (nf) nf.onsubmit = async e => {
        e.preventDefault();
        if (await saveSessionNote()) statusEl.textContent = 'Saved study note to ' + (p ? p.title : 'goal') + '.';
      };
      m.querySelector('[data-fx-log15]').onclick = async () => { await logTime(targetId, 15); };
      m.querySelector('[data-fx-done]').onclick = async () => {
        const mins = Math.round(elapsedSec / 60);
        const noted = await saveSessionNote();
        closeModal();
        if (mins >= 1) await logTime(targetId, mins);
        await setDone(u.id, true);
        toast('Finished "' + t.title + '"' + (mins >= 1 ? ' (' + mins + 'm logged)' : '') + (noted ? ' + note saved' : '') + '. Nice focus!');
      };
      const exitFn = async () => {
        const mins = Math.round(elapsedSec / 60);
        await saveSessionNote();
        closeModal();
        if (mins >= 2) await logTime(targetId, mins);
      };
      m.querySelector('[data-fx-exit]').onclick = exitFn;
      m.querySelector('[data-fx-exit2]').onclick = exitFn;
    }, () => {
      if (timer) { clearInterval(timer); timer = null; }
      if (typeof FocusAudio !== 'undefined') FocusAudio.stop();
    });
  }

  // Pure helper for Rescue My Day: splits today's open movable tasks into { keep, move, fixedMins, keepMins }.
  function rescueSplit(availMin) {
    const todayOpen = S.units.filter(u => u.day === S.today && u.open && !u.arch);
    const fixed = todayOpen.filter(u => u.timed);
    const movable = todayOpen.filter(u => !u.timed);
    const fixedMins = fixed.reduce((a, u) => a + (u.min || 0), 0);
    const ftId = S.set.firstTask && S.set.firstTask.day === S.today ? S.set.firstTask.id : '';
    const rank = u => {
      const isFirst = u.id === ftId ? 0 : 1;
      const g = u.pid ? goal(u.pid) : null;
      const pri = g ? g.priority : 3;
      const dl = (g && g.deadline) || '9999';
      return [isFirst, pri, dl, u.t.created || 0];
    };
    movable.sort((a, b) => {
      const ra = rank(a), rb = rank(b);
      for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] < rb[i] ? -1 : 1;
      return 0;
    });
    const keep = [], move = [];
    let used = fixedMins;
    const defMin = S.set.defaultEstMin || 30;
    movable.forEach((u, idx) => {
      const m = u.min || defMin;
      if (idx === 0 && fixedMins <= availMin && keep.length === 0 && used + m <= Math.max(availMin, m)) {
        keep.push(u); used += m;
      } else if (used + m <= availMin) {
        keep.push(u); used += m;
      } else {
        move.push(u);
      }
    });
    return { fixed, keep, move, fixedMins, keepMins: used };
  }

  function rescueDayDialog() {
    const curLoad = dayLoad(S.today);
    let avail = Math.min(Math.max(60, Math.round(limitFor(S.today) / 2 / 15) * 15), Math.max(60, limitFor(S.today)));
    if (curLoad > limitFor(S.today)) avail = limitFor(S.today);
    const tomorrow = addDays(S.today, 1);
    const draw = () => {
      const sp = rescueSplit(avail);
      return '<div class="small muted" style="margin-bottom:8px">Keep <b>' + (sp.fixed.length + sp.keep.length) + '</b> essential task' + (sp.fixed.length + sp.keep.length === 1 ? '' : 's') + ' (~' + fmtMin(sp.keepMins) + '), move <b>' + sp.move.length + '</b> to tomorrow:</div>' +
        '<div class="plan-list">' +
        (sp.fixed.concat(sp.keep).length ? '<div class="grp"><div class="gh">Keep for today</div>' + sp.fixed.concat(sp.keep).map(u => '<div class="small plan-item"><span>✓ ' + h(u.t.title) + '</span><span class="spacer"></span><span class="muted">' + fmtMin(u.min || S.set.defaultEstMin || 30) + '</span></div>').join('') + '</div>' : '') +
        (sp.move.length ? '<div class="grp"><div class="gh">Move to tomorrow</div>' + sp.move.map(u => '<div class="small plan-item"><span>→ ' + h(u.t.title) + '</span><span class="spacer"></span><span class="muted">' + fmtMin(u.min || S.set.defaultEstMin || 30) + '</span></div>').join('') + '</div>' : '<div class="small muted">Everything already fits inside ' + fmtMin(avail) + '.</div>') + '</div>';
    };
    openModal('<h3>' + ic('shield') + ' Rescue my day</h3>' +
      '<p class="small muted" style="margin-top:0">Behind schedule today? Pick how much time you honestly have left and I\'ll safely move the lower-priority extras to tomorrow.</p>' +
      '<div class="lg-mins">' + [30, 60, 90, 120, 180].map(n => '<button type="button" class="' + (avail === n ? 'btn-primary' : 'btn-text') + '" data-rs-m="' + n + '">' + fmtMin(n) + '</button>').join('') + '</div>' +
      '<div id="rs-body">' + draw() + '</div>' +
      '<div class="btns"><button class="btn-primary" data-ok>Rescue my day</button><button class="btn-text" data-x>Cancel</button></div>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelectorAll('[data-rs-m]').forEach(b => {
        b.onclick = () => {
          avail = +b.dataset.rsM;
          m.querySelectorAll('[data-rs-m]').forEach(x => { x.className = (+x.dataset.rsM === avail) ? 'btn-primary' : 'btn-text'; });
          m.querySelector('#rs-body').innerHTML = draw();
        };
      });
      m.querySelector('[data-ok]').onclick = async () => {
        const sp = rescueSplit(avail);
        closeModal();
        if (!sp.move.length) { toast('Today already fits inside ' + fmtMin(avail) + '.'); return; }
        const prev = sp.move.map(u => ({ id: u.id, day: u.day }));
        for (const u of sp.move) await scheduleUnit(u.id, tomorrow, true);
        S.set.dayLimitOverride = { day: S.today, min: avail };
        await saveSettings();
        await hardReload();
        toast('Rescued: ' + sp.move.length + ' task' + (sp.move.length === 1 ? '' : 's') + ' moved to tomorrow.', {
          label: 'Undo',
          fn: async () => {
            for (const p of prev) await scheduleUnit(p.id, p.day, true);
            S.set.dayLimitOverride = null;
            await saveSettings(); await hardReload();
          },
        });
      };
    });
  }

  function morningCheckInDialog() {
    const base = baseLimitFor(S.today);
    const openCand = S.units.filter(u => u.open && !u.arch && !u.timed && (u.day === S.today || (u.day && u.day < S.today))).sort((a, b) => (isBlocked(a.pid, a.id) - isBlocked(b.pid, b.id)) || byDayThenCreated(a, b));
    const curFt = (S.set.firstTask && S.set.firstTask.day === S.today) ? S.set.firstTask.id : (openCand[0] ? openCand[0].id : '');
    let chosenMin = limitFor(S.today);
    const levels = [
      [base, 'Normal day (' + fmtMin(base) + ')'],
      [Math.max(30, Math.round(base / 2 / 15) * 15), 'Light day (' + fmtMin(Math.max(30, Math.round(base / 2 / 15) * 15)) + ')'],
      [30, 'Rough day (30m minimum)'],
    ];
    openModal('<h3>' + ic('sun') + ' 1-minute morning check-in</h3>' +
      '<div class="f"><span class="small" style="font-weight:600">1. How much energy do you have today?</span><div class="lg-mins" style="margin-top:6px">' +
        levels.map(x => '<button type="button" class="' + (chosenMin === x[0] ? 'btn-primary' : 'btn-text') + '" data-mc-m="' + x[0] + '">' + h(x[1]) + '</button>').join('') + '</div></div>' +
      '<label class="f">2. Your #1 Must-Win task today<select id="mc-first"><option value="">I will pick later</option>' +
        openCand.map(u => { const p = u.pid && projectById(u.pid); return '<option value="' + h(u.id) + '"' + (u.id === curFt ? ' selected' : '') + '>' + h(u.t.title) + (p ? ' · ' + h(p.title) : '') + '</option>'; }).join('') + '</select></label>' +
      '<label class="ck"><input type="checkbox" id="mc-trim" /> 3. Automatically move extra tasks above my limit to tomorrow</label>' +
      '<div class="btns"><button class="btn-primary" data-ok>Start my day</button><button class="btn-text" data-x>Skip</button></div>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelectorAll('[data-mc-m]').forEach(b => {
        b.onclick = () => {
          chosenMin = +b.dataset.mcM;
          m.querySelectorAll('[data-mc-m]').forEach(x => { x.className = (+x.dataset.mcM === chosenMin) ? 'btn-primary' : 'btn-text'; });
        };
      });
      m.querySelector('[data-ok]').onclick = async () => {
        const firstId = m.querySelector('#mc-first').value;
        const doTrim = m.querySelector('#mc-trim').checked;
        closeModal();
        S.set.lastCheckInDay = S.today;
        S.set.dayLimitOverride = chosenMin === base ? null : { day: S.today, min: chosenMin };
        if (firstId) {
          S.set.firstTask = { day: S.today, id: firstId };
          const fu = S.unitById[firstId];
          if (fu && fu.day !== S.today && !fu.timed) await scheduleUnit(firstId, S.today, true);
        }
        let moved = 0;
        if (doTrim) {
          const sp = rescueSplit(chosenMin);
          const tom = addDays(S.today, 1);
          for (const u of sp.move) { if (await scheduleUnit(u.id, tom, true)) moved++; }
        }
        await saveSettings();
        await hardReload();
        toast('Morning check-in done!' + (moved ? ' Moved ' + moved + ' extra task' + (moved === 1 ? '' : 's') + ' to tomorrow.' : ''));
      };
    });
  }

  function procrastinationDialog(id) {
    const u = S.unitById[id]; if (!u) return;
    const cnt = postponeCount(id), p = u.pid ? projectById(u.pid) : null;
    openModal('<h3>' + ic('sparkles') + ' Unstick this task</h3>' +
      '<p class="small muted" style="margin-top:0"><b>' + h(u.t.title) + '</b> has been moved forward <b>' + cnt + ' times</b>. Usually that means it feels too big, unclear, or not actually important right now. Pick one clean move:</p>' +
      '<div class="gm-grid">' +
        '<button class="btn-primary" data-un="shrink">' + ic('bolt') + ' Shrink it: create a 15m starter step for today</button>' +
        '<button class="btn-text" data-un="breakdown">' + ic('sparkles') + ' Break down into 4–6 small steps</button>' +
        '<button class="btn-text" data-un="drop">' + ic('inbox') + ' Move back to backlog (clear its date)</button>' +
        (u.pid ? '<button class="btn-text" data-un="park">' + ic('clock') + ' Park "' + h(p ? p.title : 'this goal') + '" for now</button>' : '') +
        '<button class="btn-text" data-un="reset">Keep it and reset the nudge</button></div>' +
      '<div class="btns"><span class="spacer"></span><button class="btn-text" data-x>Close</button></div>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelectorAll('[data-un]').forEach(b => {
        b.onclick = async () => {
          const k = b.dataset.un;
          closeModal();
          if (k === 'breakdown') { breakdownTaskDialog(id); return; }
          if (k === 'shrink') {
            await createTask({ title: 'First 15 min: ' + u.t.title, projectId: u.pid, minutes: 15, dueDay: S.today, quiet: true });
            if (S.set.postponeCounts) delete S.set.postponeCounts[id];
            await saveSettings(); await hardReload();
            toast('Added a tiny 15-minute starter step for today!');
          } else if (k === 'drop') {
            if (S.set.postponeCounts) delete S.set.postponeCounts[id];
            await saveSettings();
            await scheduleUnit(id, null, true);
            await hardReload();
            toast('Moved "' + u.t.title + '" back to the backlog.');
          } else if (k === 'park' && u.pid) {
            acts['toggle-park']({ dataset: { id: u.pid } });
          } else if (k === 'reset') {
            if (S.set.postponeCounts) delete S.set.postponeCounts[id];
            await saveSettings(); render();
            toast('Nudge reset.');
          }
        };
      });
    });
  }
