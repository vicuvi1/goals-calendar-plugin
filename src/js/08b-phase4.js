  // ---------- Phase 4: Goal modes (Job pipeline, Exam readiness, Skill split) & Streak shield ----------
  function jobStageLabel(k) { const f = JOB_STAGES.find(x => x.k === k); return f ? f.label : k; }
  function goalModeHtml(pid, st) {
    const g = st.g;
    if (g.mode === 'job') {
      const items = (g.jobItems || []).slice().sort((a, b) => (b.appliedOn || '') > (a.appliedOn || '') ? 1 : -1);
      const total = items.length;
      const replies = items.filter(x => x.stage === 'reply' || x.stage === 'interview' || x.stage === 'offer').length;
      const interviews = items.filter(x => x.stage === 'interview' || x.stage === 'offer').length;
      const offers = items.filter(x => x.stage === 'offer').length;
      const dueN = items.filter(x => x.stage === 'applied' && x.followUpOn && x.followUpOn <= S.today).length;
      const pct = n => total > 0 ? Math.round(n / total * 100) + '%' : '—';
      return '<div class="section card mode-card"><div class="row"><h4 class="spacer" style="margin:0">' + ic('target') + ' Job search pipeline</h4>' +
        '<button class="btn-primary" data-act="job-add" data-id="' + h(pid) + '">' + ic('plus') + ' Add application</button></div>' +
        '<div class="funnel"><div class="fn-s"><b>' + total + '</b><span>Applied</span></div>' +
        '<div class="fn-s"><b>' + replies + '</b><span>Replies (' + pct(replies) + ')</span></div>' +
        '<div class="fn-s"><b>' + interviews + '</b><span>Interviews (' + pct(interviews) + ')</span></div>' +
        '<div class="fn-s ok"><b>' + offers + '</b><span>Offers</span></div></div>' +
        (total >= 5 ? '<div class="small muted" style="margin-top:8px">Your real rate: <b>' + pct(replies) + '</b> reply rate · <b>' + pct(interviews) + '</b> interview rate.' + (dueN ? ' <span class="warn">' + dueN + ' due for follow-up.</span>' : '') + '</div>' : '') +
        (items.length ? '<div class="job-list">' + items.slice(0, 20).map(it => {
          const fuDue = it.stage === 'applied' && it.followUpOn && it.followUpOn <= S.today;
          return '<div class="job-row"><div class="spacer"><b>' + h(it.company) + '</b>' + (it.role ? ' <span class="muted">· ' + h(it.role) + '</span>' : '') +
            '<div class="small muted">' + (it.appliedOn ? 'Sent ' + h(fmtDay(it.appliedOn)) : '') + (fuDue ? ' · <span class="warn">Follow-up due</span>' : it.stage === 'applied' && it.followUpOn ? ' · follow up ' + h(fmtDay(it.followUpOn)) : '') + (it.note ? ' · ' + h(it.note) : '') + '</div></div>' +
            '<select data-job-stage="' + h(it.id) + '" data-pid="' + h(pid) + '" aria-label="Stage for ' + h(it.company) + '">' + JOB_STAGES.map(s => '<option value="' + s.k + '"' + (it.stage === s.k ? ' selected' : '') + '>' + h(s.label) + '</option>').join('') + '</select>' +
            (fuDue ? '<button class="btn-text ib" data-act="job-fu" data-pid="' + h(pid) + '" data-id="' + h(it.id) + '" title="Mark followed up (+7d)">' + ic('check') + '</button>' : '') +
            '<button class="btn-text ib" data-act="job-del" data-pid="' + h(pid) + '" data-id="' + h(it.id) + '" aria-label="Delete ' + h(it.company) + '">' + ic('x') + '</button></div>';
        }).join('') + '</div>' : '<div class="small muted" style="margin-top:8px">Log each application here to track reply rates and get automatic 7-day follow-up reminders.</div>') + '</div>';
    }
    if (g.mode === 'exam') {
      const sc = (g.examScores || []).slice().sort((a, b) => (a.day || '') < (b.day || '') ? -1 : 1);
      const scale = g.examScale || 10, tgt = g.examTarget || scale;
      const latest = sc.length ? sc[sc.length - 1] : null;
      const gap = latest ? Math.round((tgt - latest.score) * 10) / 10 : null;
      return '<div class="section card mode-card"><div class="row"><h4 class="spacer" style="margin:0">' + ic('trophy') + ' Exam readiness &amp; spaced review</h4>' +
        '<button class="btn-text" data-act="spaced-rev" data-id="' + h(pid) + '">' + ic('repeat') + ' Spaced review</button>' +
        '<button class="btn-primary" data-act="exam-score" data-id="' + h(pid) + '">' + ic('plus') + ' Log mock score</button></div>' +
        '<div class="small muted" style="margin-top:6px">Target grade: <b>' + tgt + ' / ' + scale + '</b>' +
        (latest ? ' · Latest: <b>' + latest.score + ' / ' + scale + '</b> (' + (gap <= 0 ? '<span class="diag-ok">target reached!</span>' : gap + ' points to go') + ')' : ' · Log practice tests to track your score trend.') + '</div>' +
        (sc.length ? '<div class="score-bars">' + sc.slice(-10).map(x => {
          const hp = clamp(Math.round(x.score / scale * 100), 6, 100);
          return '<div class="sb-col" title="' + h(x.label + ' (' + fmtDay(x.day) + '): ' + x.score + '/' + scale) + '"><div class="sb-v">' + x.score + '</div><div class="sb-bar"><i style="height:' + hp + '%;' + (x.score >= tgt ? 'background:var(--ok)' : '') + '"></i></div><div class="sb-l">' + h(x.label.slice(0, 8)) + '</div></div>';
        }).join('') + '</div><div class="job-list">' + sc.slice().reverse().slice(0, 8).map(x =>
          '<div class="job-row"><span class="spacer"><b>' + h(x.label) + '</b> <span class="small muted">· ' + h(fmtDay(x.day)) + '</span></span><b>' + x.score + ' / ' + scale + '</b>' +
          '<button class="btn-text ib" data-act="exam-del" data-pid="' + h(pid) + '" data-id="' + h(x.id) + '" aria-label="Delete score">' + ic('x') + '</button></div>').join('') + '</div>' : '') + '</div>';
    }
    if (g.mode === 'lang') {
      const sb = skillBreakdown(pid);
      return '<div class="section card mode-card"><div class="row"><h4 class="spacer" style="margin:0">' + ic('chart') + ' Skill balance</h4>' +
        '<span class="small muted">' + (sb.total > 0 ? (sb.basis === 'hours' ? (Math.round(sb.total * 10) / 10) + ' h tagged' : sb.total + ' tasks tagged') : 'Tag tasks by skill in Quick-Add') + '</span></div>' +
        (sb.total > 0 ? '<div class="sk-stack">' + sb.items.filter(x => x.pct > 0).map(x => '<div class="sk-seg" style="width:' + x.pct + '%;background:' + h(x.color) + '" title="' + h(x.name + ': ' + x.pct + '%') + '"></div>').join('') + '</div>' : '') +
        '<div class="sk-legend">' + sb.items.map(x => '<span class="sk-chip"><span class="dot" style="background:' + h(x.color) + '"></span><b>' + h(x.name) + '</b> <span class="muted">' + x.pct + '%</span></span>').join('') + '</div>' +
        (sb.neglected ? '<div class="small warn" style="margin-top:8px">' + ic('alert') + ' <b>' + h(sb.neglected.name) + '</b> is only ' + sb.neglected.pct + '% of your practice — schedule a ' + h(sb.neglected.name.toLowerCase()) + ' session next.</div>' : '') + '</div>';
    }
    return '';
  }

  function followUpsTodayHtml() {
    const due = dueFollowUps();
    if (!due.length) return '';
    return '<div class="card fu-card"><div class="row"><h4 class="spacer" style="margin:0">' + ic('target') + ' Follow-ups due (' + due.length + ')</h4></div>' +
      due.slice(0, 4).map(x => '<div class="fu-row"><span class="dot" style="background:' + h(x.color) + '"></span><span class="spacer"><b>' + h(x.item.company) + '</b>' + (x.item.role ? ' · ' + h(x.item.role) : '') + ' <span class="small muted">(' + x.daysAgo + 'd ago)</span></span>' +
        '<button class="btn-text" data-act="job-reply" data-pid="' + h(x.pid) + '" data-id="' + h(x.item.id) + '">Got reply</button>' +
        '<button class="btn-text" data-act="job-fu" data-pid="' + h(x.pid) + '" data-id="' + h(x.item.id) + '">Followed up</button></div>').join('') + '</div>';
  }

  function jobAddDialog(pid) {
    const g = goal(pid);
    openModal('<h3>Add job application</h3><form id="ja-form">' +
      '<label class="f">Company<input type="text" id="ja-co" required placeholder="Acme Corp" autofocus /></label>' +
      '<label class="f">Role<input type="text" id="ja-role" placeholder="Frontend / Backend / Support…" /></label>' +
      '<div class="fields"><label class="f">Applied on<input type="date" id="ja-day" value="' + h(S.today) + '" /></label>' +
      '<label class="f">Follow-up reminder<input type="date" id="ja-fu" value="' + h(addDays(S.today, 7)) + '" /></label></div>' +
      '<label class="f">Stage<select id="ja-st">' + JOB_STAGES.map(s => '<option value="' + s.k + '">' + h(s.label) + '</option>').join('') + '</select></label>' +
      '<label class="f">Note (optional)<input type="text" id="ja-note" placeholder="Referral, link, salary…" /></label>' +
      '<div class="btns"><button class="btn-primary" type="submit">Add application</button><button class="btn-text" type="button" data-x>Cancel</button></div></form>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('#ja-form').onsubmit = async e => {
        e.preventDefault();
        const co = m.querySelector('#ja-co').value.trim(); if (!co) return;
        const day = validDay(m.querySelector('#ja-day').value) ? m.querySelector('#ja-day').value : S.today;
        const fu = validDay(m.querySelector('#ja-fu').value) ? m.querySelector('#ja-fu').value : addDays(day, 7);
        const it = { id: uid(), company: co, role: m.querySelector('#ja-role').value.trim(), stage: m.querySelector('#ja-st').value || 'applied', appliedOn: day, followUpOn: fu, note: m.querySelector('#ja-note').value.trim() };
        g.jobItems.push(it);
        if (g.measure.type === 'count') g.log[day] = (+g.log[day] || 0) + 1;
        closeModal();
        if (await saveGoal(pid)) { render(); toast('Application logged for ' + co + '.'); }
      };
    });
  }

  function examScoreDialog(pid) {
    const g = goal(pid), scale = g.examScale || 10;
    openModal('<h3>Log mock / practice score</h3><form id="es-form">' +
      '<label class="f">Test or chapter name<input type="text" id="es-lbl" required placeholder="Mock exam #1" autofocus /></label>' +
      '<div class="fields"><label class="f">Score (out of ' + scale + ')<input type="number" id="es-val" min="0" max="' + scale + '" step="0.1" required placeholder="8.5" /></label>' +
      '<label class="f">Date<input type="date" id="es-day" value="' + h(S.today) + '" /></label></div>' +
      '<div class="btns"><button class="btn-primary" type="submit">Save score</button><button class="btn-text" type="button" data-x>Cancel</button></div></form>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('#es-form').onsubmit = async e => {
        e.preventDefault();
        const label = m.querySelector('#es-lbl').value.trim();
        const score = parseFloat(m.querySelector('#es-val').value);
        if (!label || isNaN(score) || score < 0) { toast('Enter a name and valid score.'); return; }
        const day = validDay(m.querySelector('#es-day').value) ? m.querySelector('#es-day').value : S.today;
        g.examScores.push({ id: uid(), label, score: Math.min(scale, Math.round(score * 10) / 10), day });
        closeModal();
        if (await saveGoal(pid)) { render(); toast('Score saved: ' + score + ' / ' + scale + '.'); }
      };
    });
  }

  function spacedRevDialog(pid) {
    const g = goal(pid);
    openModal('<h3>Schedule spaced revision</h3>' +
      '<p class="small muted" style="margin-top:0">Creates 3 short review sessions so a topic stays fresh until exam day: in <b>3 days (20m)</b>, <b>7 days (20m)</b>, and <b>14 days (15m)</b>.</p>' +
      '<form id="sr-form"><label class="f">Topic you just learned<input type="text" id="sr-topic" required placeholder="Chapter 4: Thermodynamics" autofocus /></label>' +
      '<label class="f">Learned on<input type="date" id="sr-base" value="' + h(S.today) + '" /></label>' +
      '<div class="btns"><button class="btn-primary" type="submit">Create 3 reviews</button><button class="btn-text" type="button" data-x>Cancel</button></div></form>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('#sr-form').onsubmit = async e => {
        e.preventDefault();
        const topic = m.querySelector('#sr-topic').value.trim(); if (!topic) return;
        const base = validDay(m.querySelector('#sr-base').value) ? m.querySelector('#sr-base').value : S.today;
        const plan = [[3, 20, 'Review 1/3'], [7, 20, 'Review 2/3'], [14, 15, 'Review 3/3']];
        closeModal();
        let n = 0;
        for (const step of plan) {
          let d = addDays(base, step[0]);
          if (g.deadline && d > g.deadline && g.deadline >= S.today) d = g.deadline;
          if (await createTask({ title: step[2] + ': ' + topic, projectId: pid, minutes: step[1], dueDay: d, quiet: true })) n++;
        }
        await hardReload();
        toast(n + ' spaced review sessions scheduled for "' + topic + '".');
      };
    });
  }

  function shieldDialog() {
    const k = streak(), ym = S.today.slice(0, 7), yest = addDays(S.today, -1);
    const maxM = S.set.streakShieldsPerMonth != null ? S.set.streakShieldsPerMonth : 2;
    const used = Object.keys(S.set.shieldDays || {}).filter(d => d.slice(0, 7) === ym && S.set.shieldDays[d]).sort();
    const left = Math.max(0, maxM - used.length);
    const isTodaySh = !!(S.set.shieldDays && S.set.shieldDays[S.today]);
    const isYestSh = !!(S.set.shieldDays && S.set.shieldDays[yest]);
    openModal('<h3>' + ic('shield') + ' Streak shield</h3>' +
      '<p class="small muted" style="margin-top:0">Sick day, exam day, or travel? A streak shield protects a rest day so it never wipes out your streak. You have <b>' + left + ' of ' + maxM + '</b> left this month.</p>' +
      '<div class="btns" style="margin-top:6px">' +
      (isYestSh ? '<button class="btn-text" data-sh-off="' + yest + '">Remove shield on yesterday</button>' : '<button class="btn-primary" data-sh-on="' + yest + '"' + (left <= 0 ? ' disabled' : '') + '>Protect yesterday (' + h(fmtDay(yest)) + ')</button>') +
      (isTodaySh ? '<button class="btn-text" data-sh-off="' + S.today + '">Remove shield on today</button>' : '<button class="btn-text" data-sh-on="' + S.today + '"' + (left <= 0 ? ' disabled' : '') + '>Protect today (rest day)</button>') +
      '</div>' +
      (used.length ? '<div class="small muted" style="margin-top:12px">Shielded this month: ' + used.map(d => h(fmtDay(d))).join(', ') + '</div>' : '') +
      '<div class="btns"><span class="spacer"></span><button class="btn-text" data-x>Close</button></div>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelectorAll('[data-sh-on]').forEach(b => {
        b.onclick = async () => {
          S.set.shieldDays = S.set.shieldDays || {};
          S.set.shieldDays[b.dataset.shOn] = true;
          closeModal();
          if (await saveSettings()) { render(); toast('Streak shielded for ' + fmtDay(b.dataset.shOn) + '.'); }
        };
      });
      m.querySelectorAll('[data-sh-off]').forEach(b => {
        b.onclick = async () => {
          if (S.set.shieldDays) delete S.set.shieldDays[b.dataset.shOff];
          closeModal();
          if (await saveSettings()) { render(); toast('Shield removed.'); }
        };
      });
    });
  }
