  // ---------- Phase 11: Goal Resources Hub, Full Starter Blueprints, and Life Balance Check ----------
  function safeUrl(raw) {
    let s = String(raw || '').trim();
    if (!s) return '';
    if (/^(javascript|data|vbscript|file):/i.test(s)) return '';
    if (!/^https?:\/\//i.test(s)) {
      if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(s)) s = 'https://' + s;
      else return '';
    }
    try {
      const u = new URL(s);
      return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : '';
    } catch (e) { return ''; }
  }

  async function addGoalResource(pid, title, rawUrl) {
    const url = safeUrl(rawUrl);
    if (!pid || !url) return false;
    const g = goal(pid);
    g.resources = Array.isArray(g.resources) ? g.resources : [];
    const label = String(title || '').trim().slice(0, 60) || url.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0];
    g.resources.push({ id: uid(), title: label, url });
    return await saveGoal(pid);
  }

  function goalResourcesHtml(pid) {
    const g = goal(pid), list = Array.isArray(g.resources) ? g.resources : [];
    return '<div class="section card res-card"><h4>' + ic('link') + ' Pinned links &amp; resources' + (list.length ? ' <span class="muted small">(' + list.length + ')</span>' : '') + '</h4>' +
      '<p class="small muted" style="margin:0 0 8px">Keep your study decks, CV, syllabus, or practice site 1 click away.</p>' +
      (list.length ? '<div class="res-list">' + list.map(r => {
        const href = safeUrl(r.url);
        if (!href) return '';
        return '<div class="res-chip"><a href="' + h(href) + '" target="_blank" rel="noopener noreferrer">' + ic('link') + ' <span>' + h(r.title) + '</span></a>' +
          '<button type="button" class="res-x" data-act="res-del" data-pid="' + h(pid) + '" data-id="' + h(r.id) + '" aria-label="Remove link ' + h(r.title) + '">' + ic('x') + '</button></div>';
      }).join('') + '</div>' : '') +
      '<form id="gr-form" class="gr-form"><input type="text" id="gr-title" placeholder="Name (e.g. Anki deck, My CV)" aria-label="Link title" required />' +
      '<input type="text" id="gr-url" placeholder="https://…" aria-label="Link URL" required />' +
      '<button class="btn-primary" type="submit">Pin</button></form></div>';
  }

  // ---- Full Multi-Step Starter Blueprints ----
  const BLUEPRINTS = {
    spanish_b2: {
      title: 'Reach B2 in Spanish',
      icon: '🇪🇸',
      color: '#e91e63',
      category: 'Language',
      mode: 'lang',
      why: 'Speak and understand Spanish comfortably at B2 level.',
      days: 180,
      type: 'hours',
      total: 180,
      weekly: 7,
      minDay: 15,
      habit: { title: '15m Spanish flashcards', icon: '🇪🇸' },
      milestones: [
        { title: 'Solid B1 grammar & 1,000 core words', atPct: 0.22 },
        { title: 'First 30-min conversation without switching to English', atPct: 0.48 },
        { title: 'Pass a full timed B2 mock exam', atPct: 0.78 },
        { title: 'Ready for B2 certificate / fluency check', atPct: 0.96 },
      ],
      tasks: [
        { title: 'Take a 20-min placement test to spot grammar gaps', minutes: 25, dayOffset: 0, energy: 'high', skill: 'Grammar', msIdx: 0 },
        { title: 'Listen to 1 Spanish podcast episode + note 10 phrases', minutes: 35, dayOffset: 1, energy: 'low', skill: 'Listening', msIdx: 0 },
        { title: 'Read 1 graded article aloud and summarize in 5 sentences', minutes: 30, dayOffset: 2, energy: 'med', skill: 'Reading', msIdx: 0 },
        { title: 'Book or run a 30-min speaking session (tutor or shadowing)', minutes: 30, dayOffset: 3, energy: 'high', skill: 'Speaking', msIdx: 1 },
        { title: 'Review subjunctive triggers with 15 practice sentences', minutes: 40, dayOffset: 5, energy: 'high', skill: 'Grammar', msIdx: 0 },
      ],
    },
    second_job: {
      title: 'Land a Second Job',
      icon: '💼',
      color: '#2196f3',
      category: 'Career',
      mode: 'job',
      why: 'Build financial freedom and career leverage.',
      days: 90,
      type: 'count',
      unit: 'applications',
      total: 40,
      weekly: 5,
      habit: { title: 'Check job boards & replies (15m)', icon: '💼' },
      milestones: [
        { title: 'Tailored CV, LinkedIn & portfolio ready', atPct: 0.16 },
        { title: 'First 15 targeted applications sent', atPct: 0.45 },
        { title: '3+ live interviews completed', atPct: 0.75 },
        { title: 'Offer signed', atPct: 0.96 },
      ],
      tasks: [
        { title: 'Polish CV with 3 clear results-driven bullets per role', minutes: 45, dayOffset: 0, energy: 'high', msIdx: 0 },
        { title: 'Shortlist 10 realistic roles that fit your schedule', minutes: 30, dayOffset: 1, energy: 'low', msIdx: 0 },
        { title: 'Send first 3 tailored applications + log in pipeline', minutes: 60, dayOffset: 2, energy: 'high', msIdx: 1 },
        { title: 'Draft answers to the top 5 interview questions', minutes: 40, dayOffset: 4, energy: 'med', msIdx: 2 },
      ],
    },
    ace_exams: {
      title: 'Pass Exams with a 10',
      icon: '🎓',
      color: '#ff9800',
      category: 'Study',
      mode: 'exam',
      examTarget: 10,
      why: 'Walk into exam day calm, prepared, and aiming for top marks.',
      days: 56,
      type: 'hours',
      total: 80,
      weekly: 10,
      minDay: 20,
      habit: { title: '20m active recall / spaced review', icon: '🎓' },
      milestones: [
        { title: 'Full syllabus broken into topics', atPct: 0.18 },
        { title: 'All core chapters summarized', atPct: 0.52 },
        { title: '3 timed past papers scored 9+', atPct: 0.80 },
        { title: 'Final weak-spot polish before exam day', atPct: 0.95 },
      ],
      tasks: [
        { title: 'List every exam topic and mark Weak / Medium / Strong', minutes: 30, dayOffset: 0, energy: 'med', msIdx: 0 },
        { title: 'Deep study block on hardest topic #1', minutes: 60, dayOffset: 1, energy: 'high', msIdx: 1 },
        { title: 'Solve 1 timed past exam paper and log score', minutes: 90, dayOffset: 3, energy: 'high', msIdx: 2 },
        { title: 'Review mistake log & redo wrong problems', minutes: 40, dayOffset: 5, energy: 'med', msIdx: 3 },
      ],
    },
    fitness_12w: {
      title: '12-Week Fitness & Energy',
      icon: '💪',
      color: '#4caf50',
      category: 'Health',
      mode: '',
      why: 'Feel stronger, sleep better, and boost daily focus.',
      days: 84,
      type: 'count',
      unit: 'workouts',
      total: 36,
      weekly: 3,
      habit: { title: '10m mobility or brisk walk', icon: '💪' },
      milestones: [
        { title: 'Month 1: 12 workouts completed', atPct: 0.33 },
        { title: 'Month 2: 24 workouts + higher intensity', atPct: 0.67 },
        { title: 'Month 3: 36 workouts locked in as a habit', atPct: 0.98 },
      ],
      tasks: [
        { title: 'Pick 3 fixed workout days & times for the week', minutes: 15, dayOffset: 0, energy: 'low', msIdx: 0 },
        { title: 'Workout session #1 (baseline strength / cardio)', minutes: 45, dayOffset: 1, energy: 'high', msIdx: 0 },
        { title: 'Workout session #2', minutes: 45, dayOffset: 3, energy: 'high', msIdx: 0 },
      ],
    },
  };

  async function applyBlueprint(key, opts) {
    const bp = BLUEPRINTS[key];
    if (!bp) throw new Error('Unknown blueprint.');
    if (!API.addProject) throw new Error('Cannot create new projects on this host version.');
    opts = opts || {};
    const title = String(opts.title || bp.title).trim() || bp.title;
    const deadline = (opts.deadline && validDay(opts.deadline)) ? opts.deadline : addDays(S.today, bp.days);
    const totalDays = Math.max(7, diffDays(S.today, deadline));
    const weekly = isFinite(+opts.weekly) && +opts.weekly >= 0 ? +opts.weekly : bp.weekly;
    const pid = resolveProjectId(await API.addProject({ title, theme: { primary: bp.color } }));
    if (!pid) throw new Error('Host did not return a project ID.');
    await loadActive(); buildIndex();
    const p = projectById(pid);
    if (p && API.updateProject) {
      try { await API.updateProject(pid, { theme: Object.assign({}, p.theme, { primary: bp.color }) }); p.theme = Object.assign({}, p.theme, { primary: bp.color }); } catch (e) { /* optional */ }
    }
    const milestones = bp.milestones.map(m => ({
      id: uid(),
      title: m.title,
      date: addDays(S.today, Math.max(1, Math.round(totalDays * m.atPct))),
    }));
    const g = normGoal({
      deadline,
      startDay: S.today,
      icon: bp.icon,
      why: bp.why,
      category: bp.category,
      mode: bp.mode,
      examTarget: bp.examTarget || 10,
      minDay: bp.minDay || 0,
      milestones,
      measure: { type: bp.type, total: bp.total, unit: bp.unit || '', weekly },
      priority: 1,
    });
    S.goals[pid] = g;
    await saveGoal(pid);
    for (const tk of bp.tasks) {
      const msId = (tk.msIdx != null && milestones[tk.msIdx]) ? milestones[tk.msIdx].id : '';
      await createTask({
        title: tk.title,
        projectId: pid,
        minutes: tk.minutes || 30,
        dueDay: addDays(S.today, tk.dayOffset || 0),
        milestoneId: msId,
        energy: tk.energy || '',
        skill: tk.skill || '',
        quiet: true,
      });
    }
    if (opts.addHabit && bp.habit) {
      S.set.habits = Array.isArray(S.set.habits) ? S.set.habits : [];
      if (!S.set.habits.some(x => x.title.toLowerCase() === bp.habit.title.toLowerCase())) {
        S.set.habits.push({ id: uid(), title: bp.habit.title, icon: bp.habit.icon || bp.icon, goalId: pid, archived: false });
        await saveSettings();
      }
    }
    await reloadTasks();
    S.sig = signature();
    S.tab = 'goals'; S.openGoalId = pid;
    render();
    celebrate();
    return { pid, milestones: milestones.length, tasks: bp.tasks.length };
  }

  function blueprintsDialog() {
    let selected = '';
    const renderGallery = () => '<p class="small muted" style="margin-top:0">Pick a complete multi-milestone starter plan. You can customize the name, deadline, and weekly pace before creating it.</p>' +
      '<div class="bp-grid">' + Object.keys(BLUEPRINTS).map(k => {
        const b = BLUEPRINTS[k];
        return '<button type="button" class="bp-card" data-bp-pick="' + h(k) + '" style="--gc:' + h(b.color) + '">' +
          '<div class="row"><span class="g-ic" style="font-size:1.3rem">' + h(b.icon) + '</span><b>' + h(b.title) + '</b></div>' +
          '<div class="small muted" style="margin-top:4px">' + b.milestones.length + ' milestones · ' + b.tasks.length + ' starter tasks · ' + b.weekly + ' ' + (b.type === 'hours' ? 'h' : b.unit || 'tasks') + '/wk</div></button>';
      }).join('') + '</div>';

    const renderPreview = key => {
      const b = BLUEPRINTS[key], defDl = addDays(S.today, b.days);
      return '<div class="row" style="margin-bottom:8px"><button type="button" class="btn-text" data-bp-back>' + ic('back') + ' All blueprints</button></div>' +
        '<div class="fields"><label class="f">Goal name<input type="text" id="bp-title" value="' + h(b.title) + '" required /></label>' +
        '<label class="f">Deadline<input type="date" id="bp-dl" value="' + h(defDl) + '" /></label>' +
        '<label class="f">Weekly target (' + h(b.type === 'hours' ? 'hours' : b.unit || 'tasks') + '/wk)<input type="number" id="bp-wk" min="0" step="1" value="' + h(b.weekly) + '" /></label></div>' +
        (b.habit ? '<label class="ck" style="margin:8px 0"><input type="checkbox" id="bp-hab" checked /> Also add daily habit: <b>' + h(b.habit.icon + ' ' + b.habit.title) + '</b></label>' : '') +
        '<div class="plan-list" style="margin-top:8px"><div class="grp"><div class="gh">Checkpoints included (' + b.milestones.length + ')</div>' +
          b.milestones.map(m => '<div class="small plan-item">' + ic('milestone') + ' <span>' + h(m.title) + '</span></div>').join('') + '</div>' +
          '<div class="grp"><div class="gh">First week starter tasks (' + b.tasks.length + ')</div>' +
          b.tasks.map(t => '<div class="small plan-item"><span>• ' + h(t.title) + '</span><span class="spacer"></span><span class="muted">' + fmtMin(t.minutes) + '</span></div>').join('') + '</div></div>' +
        '<div class="btns"><button type="button" class="btn-primary" data-bp-go>' + ic('sparkles') + ' Create full plan</button><span class="spacer"></span><button type="button" class="btn-text" data-x>Cancel</button></div>';
    };

    openModal('<h3>' + ic('sparkles') + ' Starter Blueprints</h3><div id="bp-body">' + renderGallery() + '</div><div class="btns" id="bp-foot"><span class="spacer"></span><button class="btn-text" data-x>Close</button></div>', m => {
      const body = m.querySelector('#bp-body'), foot = m.querySelector('#bp-foot');
      const wire = () => {
        m.querySelectorAll('[data-x]').forEach(b => { b.onclick = closeModal; });
        body.querySelectorAll('[data-bp-pick]').forEach(b => {
          b.onclick = () => {
            selected = b.dataset.bpPick;
            foot.style.display = 'none';
            body.innerHTML = renderPreview(selected);
            wire();
          };
        });
        const back = body.querySelector('[data-bp-back]');
        if (back) back.onclick = () => {
          selected = '';
          foot.style.display = '';
          body.innerHTML = renderGallery();
          wire();
        };
        const go = body.querySelector('[data-bp-go]');
        if (go) go.onclick = async () => {
          const title = body.querySelector('#bp-title').value.trim();
          const deadline = body.querySelector('#bp-dl').value;
          const weekly = +body.querySelector('#bp-wk').value || 0;
          const addHabit = !!(body.querySelector('#bp-hab') && body.querySelector('#bp-hab').checked);
          closeModal();
          try {
            const r = await applyBlueprint(selected, { title, deadline, weekly, addHabit });
            toast('Created "' + title + '" with ' + r.milestones + ' milestones and ' + r.tasks + ' starter tasks!');
          } catch (e) { toast('Could not create blueprint: ' + errMsg(e)); }
        };
      };
      wire();
    });
  }

  // ---- Life Balance Check (for Week review) ----
  function lifeBalanceData(wr) {
    const ps = goalProjects().filter(p => !goal(p.id).completed && !goal(p.id).paused);
    if (!ps.length) return { basis: 'hours', total: 0, items: [], dominant: null, neglected: [] };
    const raw = ps.map(p => {
      const g = goal(p.id), ls = S.leaves[p.id] || [];
      let ms = 0;
      ls.forEach(t => { const o = t.timeSpentOnDay || {}; Object.keys(o).forEach(d => { if (d >= wr[0] && d <= wr[1] && typeof o[d] === 'number') ms += o[d]; }); });
      const doneN = ls.filter(t => t.isDone && t.doneOn && logicalDay(t.doneOn) >= wr[0] && logicalDay(t.doneOn) <= wr[1]).length;
      const cntN = g.measure.type === 'count' ? Object.keys(g.log || {}).reduce((a, d) => a + (d >= wr[0] && d <= wr[1] ? (+g.log[d] || 0) : 0), 0) : 0;
      return { pid: p.id, title: p.title, icon: g.icon || '', color: colorOf(p.id), pri: g.priority, hrs: ms / 3600000, acts: doneN + cntN };
    });
    const totH = raw.reduce((a, x) => a + x.hrs, 0);
    const totA = raw.reduce((a, x) => a + x.acts, 0);
    const basis = totH > 0 ? 'hours' : 'actions';
    const total = basis === 'hours' ? totH : totA;
    const items = raw.map(x => {
      const val = basis === 'hours' ? x.hrs : x.acts;
      return {
        pid: x.pid, title: x.title, icon: x.icon, color: x.color, pri: x.pri,
        val: Math.round(val * 10) / 10,
        pct: total > 0 ? Math.round(val / total * 100) : 0,
      };
    }).sort((a, b) => b.val - a.val || a.pri - b.pri);
    const dominant = total > 0 && items.length >= 2 && items[0].pct >= 75 ? items[0] : null;
    const neglected = dominant ? items.filter(x => x.val === 0) : [];
    return { basis, total: Math.round(total * 10) / 10, items, dominant, neglected };
  }

  function lifeBalanceHtml(wr) {
    const lb = lifeBalanceData(wr);
    if (lb.items.length < 2) return '';
    const unit = lb.basis === 'hours' ? 'h' : 'done';
    const bar = lb.total > 0
      ? '<div class="lb-bar" role="img" aria-label="Effort balance across active goals">' +
          lb.items.filter(x => x.pct > 0).map(x => '<i style="width:' + x.pct + '%;background:' + h(x.color) + '" title="' + h(x.title + ': ' + x.pct + '%') + '"></i>').join('') + '</div>'
      : '<div class="small muted">No work logged yet this week — log time or finish a task to see your balance.</div>';
    const leg = '<div class="lb-leg">' + lb.items.map(x =>
      '<span class="lb-it"><span class="dot" style="background:' + h(x.color) + '"></span>' + (x.icon ? h(x.icon) + ' ' : '') + '<b>' + h(x.title) + '</b> <span class="muted">' + x.pct + '% (' + x.val + ' ' + unit + ')</span></span>'
    ).join('') + '</div>';
    const warn = (lb.dominant && lb.neglected.length)
      ? '<div class="hint" style="margin-top:8px">' + ic('alert') + ' <b>' + h(lb.dominant.title) + '</b> took <b>' + lb.dominant.pct + '%</b> of your week while <b>' + h(lb.neglected[0].title) + '</b> got 0%. <button class="btn-text" data-act="next-step" data-id="' + h(lb.neglected[0].pid) + '">Schedule 1 small step</button></div>'
      : (lb.total > 0 ? '<div class="small muted" style="margin-top:6px">Healthy spread across your active goals this week.</div>' : '');
    return '<div class="card lb-card" style="margin-bottom:16px"><h4 style="margin:0 0 8px">' + ic('chart') + ' Life &amp; goal balance</h4>' + bar + leg + warn + '</div>';
  }
