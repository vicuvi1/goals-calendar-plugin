  // ---------- modal + toast ----------
  let prevFocus = null, modalClose = null;
  function closeModal() {
    if (!modalRoot.innerHTML) return;
    modalRoot.innerHTML = '';
    const cb = modalClose; modalClose = null; if (cb) cb();
    if (prevFocus && document.contains(prevFocus)) { try { prevFocus.focus(); } catch (e) { /* ignore */ } }
    prevFocus = null;
    if (dataPending) scheduleRefresh();
  }
  function openModal(html, onMount, onClose) {
    if (modalRoot.innerHTML) { const cb = modalClose; modalClose = null; if (cb) cb(); } else prevFocus = document.activeElement;
    modalRoot.innerHTML = '<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true" tabindex="-1">' + html + '</div></div>';
    modalClose = onClose || null;
    const bg = modalRoot.firstChild, m = bg.firstChild;
    const hd = m.querySelector('h3'); if (hd) { hd.id = 'modal-title'; m.setAttribute('aria-labelledby', 'modal-title'); }
    bg.addEventListener('mousedown', e => { if (e.target === bg) closeModal(); });
    if (onMount) onMount(m);
    setTimeout(() => { const f = m.querySelector('[autofocus]') || m.querySelector('input:not([type=hidden]),select,textarea,button'); try { (f || m).focus(); } catch (e) { /* ignore */ } }, 30);
  }
  function confirmBox(title, msg) {
    return new Promise(resolve => {
      let ans = false;
      openModal('<h3>' + h(title) + '</h3><p>' + h(msg) + '</p><div class="btns"><button class="btn-primary" data-y>Yes</button><button class="btn-text" data-n>Cancel</button></div>', m => {
        m.querySelector('[data-y]').onclick = () => { ans = true; closeModal(); };
        m.querySelector('[data-n]').onclick = closeModal;
      }, () => resolve(ans));
    });
  }
  let toastTimer;
  function toast(msg, action) {
    const root = document.getElementById('toast-root');
    root.innerHTML = '<div class="toast"><span>' + h(msg) + '</span>' + (action ? '<button type="button">' + h(action.label) + '</button>' : '') + '</div>';
    if (action) root.querySelector('button').onclick = () => { root.innerHTML = ''; action.fn(); };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { root.innerHTML = ''; }, action ? 9000 : 4500);
  }

  function moveDialog(id) {
    const u = S.unitById[id]; if (!u) return;
    const t = u.t, p = u.pid ? projectById(u.pid) : null, g = u.pid ? goal(u.pid) : null;
    const locked = u.arch ? 'This task is archived, so it can no longer be changed.' : u.timed ? 'This task has a fixed time or reminder. Reschedule it in Super Productivity itself.' : '';
    const curDep = g ? blockerOf(g, id) : '';
    const curEn = u.pid ? energyOf(u.pid, id) : '';
    const curSk = u.pid ? skillOf(u.pid, id) : '';
    const skList = (!u.arch && g && g.mode === 'lang') ? goalSkills(g) : [];
    const depOpts = (!u.arch && g) ? (S.unitsBy[u.pid] || []).filter(x => x.id !== id && !x.arch && (x.open || x.id === curDep) && !createsDepCycle(g, id, x.id)) : [];
    openModal('<h3>' + h(t.title) + '</h3><div class="small muted" style="margin-bottom:10px">' + (p ? h(p.title) + ' · ' : '') + (u.day ? 'Scheduled ' + h(fmtDay(u.day)) : 'Not scheduled') + (u.min ? ' · ' + fmtMin(u.min) + ' left' : '') +
      (u.kind === 'parent' ? '<br>Moves the whole task with its ' + u.subs.length + ' subtasks.' : '') + (g && g.deadline ? '<br>Goal deadline: ' + h(fmtDay(g.deadline)) : '') + '</div>' +
      (locked ? '<p class="warn">' + h(locked) + '</p>' :
        '<div class="btns" style="margin-top:0"><button class="btn-primary" data-mv="' + S.today + '">Today</button><button class="btn-primary" data-mv="' + addDays(S.today, 1) + '">Tomorrow</button><button class="btn-text" data-mv="' + addDays(S.today, 7) + '">In a week</button>' + (u.day ? '<button class="btn-text" data-mv="">Unschedule</button>' : '') + '</div>' +
        '<div class="row" style="margin-top:12px;align-items:flex-end"><label class="f spacer">Or pick a day<input type="date" id="mv-date" value="' + h(t.dueDay || '') + '" /></label><button class="btn-primary" data-go>Move</button></div>') +
      (!u.arch && g ? '<div class="fields" style="margin-top:10px">' +
        '<label class="f">Waits for (optional)<select id="mv-dep"><option value="">Nothing (ready now)</option>' + depOpts.map(x => '<option value="' + h(x.id) + '"' + (curDep === x.id ? ' selected' : '') + '>' + h(x.t.title) + (x.open ? '' : ' (done)') + '</option>').join('') + '</select></label>' +
        '<label class="f">Energy needed<select id="mv-en"><option value=""' + (!curEn ? ' selected' : '') + '>Any energy</option><option value="high"' + (curEn === 'high' ? ' selected' : '') + '>Deep focus</option><option value="low"' + (curEn === 'low' ? ' selected' : '') + '>Low energy</option></select></label>' +
        (skList.length ? '<label class="f">Skill area<select id="mv-skill"><option value="">None</option>' + skList.map(k => '<option value="' + h(k) + '"' + (curSk === k ? ' selected' : '') + '>' + h(k) + '</option>').join('') + '</select></label>' : '') + '</div>' : '') +
      '<div class="btns">' + (u.arch ? '' : '<button class="btn-text" data-tg' + (u.kind === 'parent' && u.subs.some(s => !s.isDone) ? ' disabled title="Finish its subtasks first"' : '') + '>' + (t.isDone ? 'Mark not done' : '✓ Mark done') + '</button>') +
      (u.open && !u.arch ? '<button class="btn-text" data-fx>' + ic('target') + ' Focus</button><button class="btn-text" data-bd>' + ic('sparkles') + ' Break down</button>' : '') +
      (u.open && !u.arch && API.startTracking ? '<button class="btn-text" data-tr>' + ic('play') + ' Start timer</button>' : '') +
      (!u.arch ? '<button class="btn-text" data-lg="15">' + ic('clock') + ' Log 15 min</button><button class="btn-text" data-lg="30">Log 30 min</button>' : '') + '<span class="spacer"></span><button class="btn-text" data-x>Close</button></div>', m => {
      m.querySelectorAll('[data-mv]').forEach(b => { b.onclick = () => { closeModal(); scheduleUnit(id, b.dataset.mv); }; });
      const go = m.querySelector('[data-go]'); if (go) go.onclick = () => { const v = m.querySelector('#mv-date').value; if (!validDay(v)) { toast('Pick a valid date first.'); return; } closeModal(); scheduleUnit(id, v); };
      const depEl = m.querySelector('#mv-dep');
      if (depEl && g) depEl.onchange = async () => {
        const v = depEl.value;
        if (v && createsDepCycle(g, id, v)) { toast('That would create a circular dependency.'); depEl.value = curDep; return; }
        if (v) g.deps[id] = v; else delete g.deps[id];
        if (await saveGoal(u.pid)) { render(); toast(v ? 'Prerequisite saved.' : 'Prerequisite cleared.'); }
      };
      const enEl = m.querySelector('#mv-en');
      if (enEl && g) enEl.onchange = async () => {
        const v = enEl.value;
        if (v) g.taskEnergy[id] = v; else delete g.taskEnergy[id];
        if (await saveGoal(u.pid)) { render(); toast('Energy tag saved.'); }
      };
      const skEl = m.querySelector('#mv-skill');
      if (skEl && g) skEl.onchange = async () => {
        const v = skEl.value;
        if (v) g.taskSkill[id] = v; else delete g.taskSkill[id];
        if (await saveGoal(u.pid)) { render(); toast('Skill tag saved.'); }
      };
      const tg = m.querySelector('[data-tg]'); if (tg) tg.onclick = () => { closeModal(); setDone(id, !t.isDone); };
      const fx = m.querySelector('[data-fx]'); if (fx) fx.onclick = () => { closeModal(); focusTask(id); };
      const bd = m.querySelector('[data-bd]'); if (bd) bd.onclick = () => { closeModal(); breakdownTaskDialog(id); };
      const tr = m.querySelector('[data-tr]'); if (tr) tr.onclick = () => { closeModal(); const s = u.kind === 'parent' ? u.subs.find(x => !x.isDone) : null; track(s ? s.id : id); };
      m.querySelectorAll('[data-lg]').forEach(b => { b.onclick = () => { closeModal(); const sub = u.kind === 'parent' ? u.subs.find(x => !x.isDone) : null; logTime(sub ? sub.id : id, +b.dataset.lg); }; });
      m.querySelector('[data-x]').onclick = closeModal;
    });
  }
  function dayDialog(day, forGoal) {
    const ps = goalProjects().filter(p => !goal(p.id).completed), list = unitsOn(day), mins = dayLoad(day), selGoal = forGoal || S.openGoalId;
    const mm = markers()[day] || [];
    openModal('<h3>' + h(fmtDay(day, { weekday: 'long', month: 'long', day: 'numeric' })) + '</h3>' +
      '<div class="small ' + (mins > limitFor(day) ? 'danger' : 'muted') + '" style="margin-bottom:10px">Planned: ' + fmtMin(mins) + ' of ' + fmtMin(limitFor(day)) + '</div>' +
      mm.map(x => '<div class="marker" style="color:' + h(x.color) + ';margin-bottom:4px">' + (x.k === 'd' ? '' + ic('flag') + ' Deadline: ' : '' + ic('milestone') + ' ') + h(x.title) + '</div>').join('') +
      (list.length ? '<div style="margin:8px 0 12px">' + list.map(u => chipHtml(u, day, true)).join('') + '</div>' : '') +
      '<form id="ad-form"><label class="f">New task<input type="text" id="ad-title" required placeholder="What needs doing?" /></label>' +
      '<label class="f">Goal<select id="ad-goal">' + ps.map(p => '<option value="' + h(p.id) + '"' + (selGoal === p.id ? ' selected' : '') + '>' + h(p.title) + '</option>').join('') + '<option value="">Inbox, no goal</option></select></label>' +
      '<label class="f">Estimated minutes<input type="number" id="ad-min" min="0" step="5" value="30" /></label>' +
      '<div class="btns"><button class="btn-primary" type="submit">Add task</button><button class="btn-text" type="button" data-x>Close</button></div></form>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelectorAll('.chip').forEach(c => { c.onclick = () => moveDialog(c.dataset.id); });
      m.querySelector('#ad-form').onsubmit = async e => {
        e.preventDefault();
        const title = m.querySelector('#ad-title').value.trim(); if (!title) return;
        const o = { title, projectId: m.querySelector('#ad-goal').value || null, minutes: +m.querySelector('#ad-min').value || 0, dueDay: day };
        closeModal();
        if (await createTask(o)) toast('Added to ' + fmtDay(day) + '.');
      };
    });
  }
  function newGoalDialog(pre) {
    pre = pre || {};
    if (!API.addProject) { toast('Your Super Productivity version cannot create projects from here. Create a project in the app instead.'); return; }
    let color = COLORS[goalProjects().length % COLORS.length];
    openModal('<h3>New goal</h3><form id="ng">' +
      '<label class="f">What do you want to achieve?<input type="text" id="ng-title" required placeholder="Reach B2 level in Spanish" value="' + h(pre.title || '') + '" autofocus /></label>' +
      '<label class="f">Why does it matter to you?<input type="text" id="ng-why" placeholder="One sentence" /></label>' +
      '<label class="f">Deadline<input type="date" id="ng-deadline" /></label>' +
      '<label class="f">Measure progress by<select id="ng-type"><option value="tasks">Tasks completed</option><option value="hours">Hours tracked with the timer (study, practice)</option><option value="count">A number I count myself (applications, chapters)</option></select></label>' +
      '<label class="f">Goal mode<select id="ng-mode">' + Object.keys(GOAL_MODES).map(k => '<option value="' + k + '"' + ((pre.mode || '') === k ? ' selected' : '') + '>' + h(GOAL_MODES[k]) + '</option>').join('') + '</select></label>' +
      '<div id="ng-extra"></div>' +
      '<div class="fields"><label class="f">Priority<select id="ng-pri">' + [1, 2, 3].map(k => '<option value="' + k + '"' + ((pre.priority || 2) === k ? ' selected' : '') + '>' + PRI[k] + '</option>').join('') + '</select></label>' +
      '<label class="f">Category<input type="text" id="ng-cat" list="ng-cat-list" maxlength="30" placeholder="Study, Career…" value="' + h(pre.category || '') + '" /><datalist id="ng-cat-list">' + allCats().map(c => '<option value="' + h(c) + '">').join('') + '</datalist></label></div>' +
      '<div class="f"><span class="small" style="font-weight:600">Colour</span><div class="swatches">' + COLORS.map(c => '<button type="button" class="sw' + (c === color ? ' on' : '') + '" data-c="' + c + '" style="background:' + c + '" aria-label="Colour ' + c + '"></button>').join('') + '</div></div>' +
      '<div class="btns"><button class="btn-primary" type="submit">Create goal</button><button class="btn-text" type="button" data-x>Cancel</button></div></form>', m => {
      const extra = m.querySelector('#ng-extra'), type = m.querySelector('#ng-type');
      const draw = () => {
        const v = type.value;
        extra.innerHTML = (v === 'hours' ? '<label class="f">Target total hours<input type="number" id="ng-total" min="1" step="1" placeholder="150" /></label>' : '') +
          (v === 'count' ? '<label class="f">What are you counting?<input type="text" id="ng-unit" placeholder="applications" /></label><label class="f">Target total<input type="number" id="ng-total" min="1" step="1" placeholder="30" /></label>' : '') +
          '<label class="f">Weekly target (' + (v === 'hours' ? 'hours' : v === 'count' ? 'per week' : 'tasks') + ', optional)<input type="number" id="ng-weekly" min="0" step="1" placeholder="5" /></label>';
      };
      if (pre.type) type.value = pre.type;
      type.onchange = draw; draw();
      if (pre.unit && m.querySelector('#ng-unit')) m.querySelector('#ng-unit').value = pre.unit;
      m.querySelectorAll('.sw').forEach(b => { b.onclick = () => { color = b.dataset.c; m.querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x === b)); }; });
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('#ng').onsubmit = async e => {
        e.preventDefault();
        const title = m.querySelector('#ng-title').value.trim(); if (!title) return;
        const dl = m.querySelector('#ng-deadline').value;
        if (dl && !validDay(dl)) { toast('That deadline is not a valid date.'); return; }
        const val = id => { const el = m.querySelector(id); return el ? el.value : ''; };
        const g = normGoal({ deadline: dl, why: val('#ng-why').trim(), startDay: S.today, mode: val('#ng-mode'), measure: { type: type.value, total: +val('#ng-total') || 0, unit: val('#ng-unit').trim(), weekly: +val('#ng-weekly') || 0 }, priority: +val('#ng-pri') || 2, category: val('#ng-cat') });
        closeModal();
        try {
          const pid = resolveProjectId(await API.addProject({ title }));
          if (!pid) throw new Error('Super Productivity did not return a project id.');
          await loadActive(); buildIndex();
          const p = projectById(pid);
          if (p && API.updateProject) { try { await API.updateProject(pid, { theme: Object.assign({}, p.theme, { primary: color }) }); p.theme = Object.assign({}, p.theme, { primary: color }); } catch (e2) { /* colour is optional */ } }
          S.goals[pid] = g; await saveGoal(pid);
          S.sig = signature(); S.tab = 'goals'; S.openGoalId = pid; render();
          toast('Goal created. Now add milestones and the first tasks.');
        } catch (err) { toast('Could not create the goal: ' + errMsg(err)); }
      };
    });
  }
  // ---------- plan a goal with an AI: copy a prompt, paste the answer back ----------
  function aiPrompt() {
    return [
      'You are my goal coach. Today is ' + S.today + '. Help me turn ONE big goal into a clear, realistic plan.',
      '',
      'How to work with me:',
      '1. Ask me questions ONE AT A TIME, in short simple language, and wait for my answer before the next one. Find out: what exactly I want and how we will know it is achieved; why it matters to me; where I am right now (my real starting level); my deadline; how many hours per week I can honestly give and on which days; what stopped me before; what I already have (courses, books, money, people who can help).',
      '2. Ask between 6 and 10 questions. If an answer is vague, ask a follow-up question.',
      '3. Then tell me honestly if the goal is realistic by my deadline with the time I have. Show the simple maths. If it is not realistic, propose a later deadline or a smaller target. Do not just agree with me.',
      '4. Show me the plan in plain words: one measurable target, 3 to 5 milestones with dates, a weekly target, and the concrete tasks for the first two weeks. Ask me if I want changes.',
      '5. When I say the plan is OK, write the FINAL PLAN as one JSON code block in exactly this format, and write nothing after it:',
      '',
      '```json',
      '{',
      '  "title": "short name of the goal",',
      '  "why": "one sentence, in my own words",',
      '  "deadline": "YYYY-MM-DD",',
      '  "category": "Study",',
      '  "priority": "high",',
      '  "measure": { "type": "hours", "total": 150, "unit": "", "weekly": 6 },',
      '  "milestones": [ { "title": "checkpoint name", "date": "YYYY-MM-DD" } ],',
      '  "tasks": [ { "title": "concrete action", "minutes": 45, "day": "YYYY-MM-DD", "milestone": "checkpoint name" } ]',
      '}',
      '```',
      '',
      'Rules for the JSON:',
      '- "measure.type" is one of: "hours" (time I study or practise, tracked with a timer), "count" (something I count myself, for example job applications; put the word in "unit"), or "tasks" (the goal is done when the task list is done; use total 0).',
      '- "total" is the number for the whole goal. "weekly" is the target per week. Both must match the maths you showed me.',
      '- "category" is one short word such as Study, Career, Health, Money or Personal. "priority" is "high", "medium" or "low"; ask me how important this goal is compared with my other goals.',
      '- 3 to 5 milestones, all dated before the deadline.',
      '- 10 to 25 tasks, each a concrete action of 15 to 120 minutes. Give a "day" only to tasks in the first two weeks, with at most ' + S.set.dailyLimitMin + ' minutes on a weekday and ' + S.set.weekendLimitMin + ' minutes on a weekend day. Use "" for the others.',
      '- "milestone" must be exactly one of the milestone titles, or "".',
      '- Talk to me in the language I use, but keep the JSON keys in English.',
      '',
      'Start now with your first question.'
    ].join('\n');
  }
  function parseAiPlan(text) {
    const a = text.indexOf('{'), b = text.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('I could not find the plan. Paste the whole last answer of the AI, including the part in curly brackets { }.');
    let o;
    try { o = JSON.parse(text.slice(a, b + 1).replace(/[“”]/g, '"')); } catch (e) { throw new Error('The plan is damaged or cut off. Ask the AI: "write the final JSON again, complete".'); }
    if (o && o.goal && typeof o.goal === 'object') o = o.goal;
    const str = v => typeof v === 'string' ? v.trim() : '';
    const title = str(o.title); if (!title) throw new Error('The plan has no goal title.');
    const m = o.measure && typeof o.measure === 'object' ? o.measure : {};
    const type = ['hours', 'count', 'tasks'].indexOf(m.type) >= 0 ? m.type : 'tasks';
    const num = v => { v = +v; return isFinite(v) && v > 0 ? v : 0; };
    const milestones = (Array.isArray(o.milestones) ? o.milestones : []).filter(x => x && str(x.title)).slice(0, 20).map(x => ({ id: uid(), title: str(x.title), date: validDay(str(x.date)) ? str(x.date) : '' }));
    const tasks = (Array.isArray(o.tasks) ? o.tasks : []).filter(x => x && str(x.title)).slice(0, 200).map(x => {
      const ms = milestones.find(k => k.title.toLowerCase() === str(x.milestone).toLowerCase());
      return { title: str(x.title), minutes: clamp(num(x.minutes), 0, 600), day: validDay(str(x.day)) && str(x.day) >= S.today ? str(x.day) : '', ms: ms ? ms.id : '' };
    });
    return { title: title, why: str(o.why), deadline: validDay(str(o.deadline)) ? str(o.deadline) : '', measure: { type: type, total: type === 'tasks' ? 0 : num(m.total), unit: type === 'count' ? str(m.unit) : '', weekly: num(m.weekly) }, category: str(o.category).slice(0, 30), priority: ({ high: 1, medium: 2, low: 3 })[str(o.priority).toLowerCase()] || 2, milestones: milestones, tasks: tasks };
  }
  async function createAiGoal(pl) {
    const color = COLORS[goalProjects().length % COLORS.length];
    try {
      const pid = resolveProjectId(await API.addProject({ title: pl.title }));
      if (!pid) throw new Error('Super Productivity did not return a project id.');
      await loadActive(); buildIndex();
      const p = projectById(pid);
      if (p && API.updateProject) { try { await API.updateProject(pid, { theme: Object.assign({}, p.theme, { primary: color }) }); } catch (e2) { /* colour is optional */ } }
      S.goals[pid] = normGoal({ deadline: pl.deadline, why: pl.why, startDay: S.today, measure: pl.measure, milestones: pl.milestones, category: pl.category, priority: pl.priority });
      if (!(await saveGoal(pid))) return;
      let n = 0;
      for (const t of pl.tasks) { if (await createTask({ title: t.title, projectId: pid, minutes: t.minutes, dueDay: t.day, milestoneId: t.ms, quiet: true })) n++; }
      await hardReload();
      S.tab = 'goals'; S.openGoalId = pid; render();
      toast('Goal created with ' + pl.milestones.length + ' milestone' + (pl.milestones.length === 1 ? '' : 's') + ' and ' + n + ' task' + (n === 1 ? '' : 's') + '.');
    } catch (err) { toast('Could not create the goal: ' + errMsg(err)); }
  }
  function aiDialog() {
    if (!API.addProject) { toast('Your Super Productivity version cannot create projects from here.'); return; }
    openModal('<h3>Plan a goal with an AI</h3>' +
      '<div class="ai-step"><b>1. Copy this prompt</b> and paste it into any AI chat (Claude, ChatGPT, Gemini…). It will ask you questions and build an honest plan with you.</div>' +
      '<textarea id="ai-prompt" rows="6" readonly aria-label="Prompt to copy">' + h(aiPrompt()) + '</textarea>' +
      '<div class="btns" style="margin-top:8px"><button class="btn-primary" data-copy>' + ic('list') + ' Copy prompt</button><button class="btn-text" data-sel>Select text</button><span class="small muted" id="ai-copied" role="status"></span></div>' +
      '<div class="ai-step" style="margin-top:18px"><b>2. Paste the AI\'s final answer here</b> (the part in curly brackets { }).</div>' +
      '<textarea id="ai-in" rows="6" placeholder="Paste the final plan here…" aria-label="Final plan from the AI"></textarea>' +
      '<div id="ai-prev"></div>' +
      '<div class="btns"><button class="btn-primary" data-check>Check the plan</button><button class="btn-text" data-x>Close</button></div>', m => {
      const prev = m.querySelector('#ai-prev'), pr = m.querySelector('#ai-prompt');
      let plan = null;
      m.querySelector('[data-x]').onclick = closeModal;
      pr.onfocus = () => pr.select();
      m.querySelector('[data-sel]').onclick = () => { pr.focus(); pr.select(); m.querySelector('#ai-copied').textContent = 'Selected. Press Ctrl+C to copy.'; };
      m.querySelector('[data-copy]').onclick = async () => {
        const ok = await copyText(pr.value, pr);
        m.querySelector('#ai-copied').textContent = ok ? 'Copied. Now paste it into the AI chat.' : 'Could not copy automatically. The text is selected: press Ctrl+C.';
      };
      m.querySelector('#ai-in').oninput = () => { plan = null; prev.innerHTML = ''; m.querySelector('[data-check]').textContent = 'Check the plan'; };
      m.querySelector('[data-check]').onclick = () => {
        if (plan) { const pl = plan; closeModal(); createAiGoal(pl); return; }
        try { plan = parseAiPlan(m.querySelector('#ai-in').value); } catch (e) { prev.innerHTML = '<p class="danger small" role="alert">' + h(errMsg(e)) + '</p>'; return; }
        const g = plan.measure, dated = plan.tasks.filter(t => t.day).length;
        prev.innerHTML = '<div class="fc yes"><div class="fc-h">' + ic('check') + ' Plan understood</div>' +
          '<div><b>' + h(plan.title) + '</b>' + (plan.why ? '<br>' + h(plan.why) : '') + '</div>' +
          '<div>Deadline: <b>' + (plan.deadline ? h(fmtDay(plan.deadline, { month: 'short', day: 'numeric', year: 'numeric' })) : 'none given') + '</b></div>' +
          '<div>Target: <b>' + (g.type === 'tasks' ? 'finish all tasks' : g.total + ' ' + h(g.type === 'hours' ? 'hours' : (g.unit || 'done'))) + '</b>' + (g.weekly ? ' · ' + g.weekly + ' per week' : '') + '</div>' +
          '<div>' + plan.milestones.length + ' milestone' + (plan.milestones.length === 1 ? '' : 's') + (plan.milestones.length ? ': ' + plan.milestones.map(x => h(x.title)).join(', ') : '') + '</div>' +
          '<div>' + plan.tasks.length + ' task' + (plan.tasks.length === 1 ? '' : 's') + ' (' + dated + ' with a day, the rest go to the backlog)</div></div>' +
          (!plan.deadline || (g.type !== 'tasks' && !g.total) ? '<p class="warn">' + ic('alert') + ' The plan has no ' + (!plan.deadline ? 'deadline' : 'target number') + ', so there will be no forecast until you add it in the goal settings.</p>' : '');
        m.querySelector('[data-check]').textContent = 'Create this goal';
      };
    });
  }
  // The honest options when a goal is behind, with the numbers worked out. Pure, so it can be tested.
  function recoverOptions(pid) {
    const st = status(pid), g = st.g, ul = unitLabel(g), r = x => Math.round(x * 10) / 10;
    const remaining = Math.max(0, st.total - st.value);
    const win = 28, rate = recentRate(pid, win).rate; // per day, recent-weighted from real work
    const perWeek = rate * 7, daysLeft = st.daysLeft == null ? null : st.daysLeft, out = [];
    // 1. more time
    if (rate > 0 && remaining > 0) {
      const d = addDays(S.today, Math.min(3650, Math.ceil(remaining / rate)));
      if (!g.deadline || d > g.deadline) out.push({ k: 'deadline', title: 'Give it more time', value: d,
        text: 'Keep working as you do now (' + r(perWeek) + ' ' + ul + ' per week) and move the deadline to <b>' + h(fmtDay(d, { month: 'short', day: 'numeric', year: 'numeric' })) + '</b>' + (g.deadline && daysLeft >= 0 ? ', ' + diffDays(g.deadline, d) + ' days later than now' : '') + '.', btn: 'Move the deadline' });
    } else if (remaining > 0) {
      out.push({ k: 'none', title: 'Give it more time', text: 'There is no pace to calculate from: nothing was recorded in the last ' + win + ' days. A later deadline alone would not help; the work has to start first.' });
    }
    // 2. a smaller target
    if (daysLeft != null && daysLeft >= 0 && remaining > 0) {
      const reach = st.value + rate * daysLeft;
      if (g.measure.type === 'tasks') {
        const drop = Math.ceil(st.total - reach);
        if (drop > 0 && drop < st.total) out.push({ k: 'none', title: 'Make the goal smaller', text: 'At your real pace you finish about ' + Math.floor(reach) + ' of ' + st.total + ' tasks by the deadline. Delete or move out the <b>' + drop + ' least important task' + (drop === 1 ? '' : 's') + '</b> and the goal fits.' });
      } else {
        const t = Math.floor(reach);
        if (t > st.value && t < st.total) out.push({ k: 'target', title: 'Make the goal smaller', value: t,
          text: 'Keep the deadline and your pace, and lower the target from ' + r(st.total) + ' to <b>' + t + ' ' + h(ul) + '</b>. That is what your real pace reaches by the deadline.', btn: 'Lower the target' });
      }
    }
    // 3. more work
    if (st.need != null && remaining > 0) {
      const need = Math.ceil(st.need * 10) / 10, extra = r(need - perWeek);
      if (extra > 0) out.push({ k: 'weekly', title: 'Do more each week', value: need,
        text: 'Keep the deadline and the target, and do <b>' + need + ' ' + h(ul) + ' per week</b> instead of ' + r(perWeek) + '. That is ' + extra + ' more every week until the deadline.' + (g.measure.type === 'hours' && need > (S.set.dailyLimitMin * 5 + S.set.weekendLimitMin * 2) / 60 ? ' <span class="danger">This is more than your daily limits allow in a week, so it is not realistic.</span>' : ''), btn: 'Set this as my weekly target' });
    }
    return { st: st, perWeek: perWeek, options: out };
  }
  function recoverDialog(pid) {
    const p = projectById(pid), ro = recoverOptions(pid), g = ro.st.g;
    if (!ro.options.length) { toast('Nothing to fix: this goal has no open amount or no deadline.'); return; }
    openModal('<h3>Get back on course</h3><p class="small muted">' + h(p.title) + '. These are the honest ways out. Pick one; you can undo it.</p>' +
      ro.options.map((o, i) => '<div class="rc"><div class="rc-n">' + (i + 1) + '</div><div class="rc-b"><b>' + h(o.title) + '</b><div class="small" style="margin:4px 0 8px">' + o.text + '</div>' + (o.btn ? '<button class="btn-primary" data-rc="' + i + '">' + h(o.btn) + '</button>' : '') + '</div></div>').join('') +
      '<div class="btns"><button class="btn-text" data-act-plan>' + ic('sparkles') + ' Plan the open tasks for me</button><span class="spacer"></span><button class="btn-text" data-x>Close</button></div>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-act-plan]').onclick = () => { closeModal(); planGoal(pid); };
      m.querySelectorAll('[data-rc]').forEach(b => { b.onclick = async () => {
        const o = ro.options[+b.dataset.rc], old = { deadline: g.deadline, total: g.measure.total, weekly: g.measure.weekly };
        if (o.k === 'deadline') g.deadline = o.value; else if (o.k === 'target') g.measure.total = o.value; else if (o.k === 'weekly') g.measure.weekly = o.value;
        closeModal();
        if (await saveGoal(pid)) { render(); toast(o.k === 'deadline' ? 'Deadline moved.' : o.k === 'target' ? 'Target lowered.' : 'Weekly target set.', { label: 'Undo', fn: async () => { g.deadline = old.deadline; g.measure.total = old.total; g.measure.weekly = old.weekly; if (await saveGoal(pid)) render(); } }); }
      }; });
    });
  }

  // ---------- close the day ----------
  function closeDayDialog() {
    const tomorrow = addDays(S.today, 1);
    const todayU = S.units.filter(u => u.day === S.today && !u.arch);
    const openToday = todayU.filter(u => u.open), overdue = S.units.filter(u => u.open && !u.arch && u.day && u.day < S.today);
    const pending = openToday.concat(overdue);
    const canTick = u => !(u.kind === 'parent' && u.subs.some(x => !x.isDone));
    let ms = 0; goalProjects().forEach(p => { ms += spentMs(p.id, S.today, S.today); });
    const gname = u => { const p = u.pid && projectById(u.pid); return p ? '<span class="dot" style="background:' + h(colorOf(u.pid)) + '"></span> ' : ''; };
    const cand = S.units.filter(u => u.open && !u.arch && !u.timed && (u.day === tomorrow || !u.day || pending.indexOf(u) >= 0)).sort((a, b) => (isBlocked(a.pid, a.id) - isBlocked(b.pid, b.id)) || (a.day === tomorrow ? 0 : 1) - (b.day === tomorrow ? 0 : 1) || byDayThenCreated(a, b));
    openModal('<h3>Close the day</h3><p class="small muted">' + h(fmtDay(S.today, { weekday: 'long', month: 'long', day: 'numeric' })) + ' · ' + fmtMin(ms / 60000) + ' recorded · ' + todayU.filter(u => !u.open).length + ' of ' + todayU.length + ' tasks done</p>' +
      (pending.length ? '<h4 style="margin:14px 0 6px">1. What about the open tasks?</h4><div class="cd-list">' + pending.map(u =>
        '<div class="cd-row"><label class="cd-t"><input type="checkbox" data-cd-done="' + h(u.id) + '"' + (canTick(u) ? '' : ' disabled title="Finish its subtasks first"') + ' /> ' + gname(u) + h(u.t.title) + (u.day < S.today ? ' <span class="danger small">overdue</span>' : '') + '</label>' +
        (u.timed ? '<span class="small muted">fixed time</span>' : '<select data-cd-mv="' + h(u.id) + '" aria-label="Move ' + h(u.t.title) + '"><option value="' + tomorrow + '">Tomorrow</option><option value="' + addDays(S.today, 2) + '">In 2 days</option><option value="' + addDays(S.today, 7) + '">Next week</option><option value="">Back to the backlog</option></select>') + '</div>').join('') +
        '</div><div class="small muted" style="margin-top:6px">Tick what you actually finished. Everything else moves to the day you choose.</div>'
        : '<p class="hint" style="color:var(--ok)">' + ic('check') + ' Nothing left open today.</p>') +
      '<h4 style="margin:16px 0 6px">' + (pending.length ? '2' : '1') + '. What do you start with tomorrow?</h4>' +
      (cand.length ? '<select id="cd-first" style="width:100%"><option value="">I will decide tomorrow</option>' + cand.map((u, i) => { const p = u.pid && projectById(u.pid); return '<option value="' + h(u.id) + '"' + (i === 0 ? ' selected' : '') + '>' + h(u.t.title) + (p ? ' · ' + h(p.title) : '') + (u.min ? ' · ' + fmtMin(u.min) : '') + '</option>'; }).join('') + '</select><div class="small muted" style="margin-top:6px">It will be at the top of Today tomorrow, so you do not have to think before starting.</div>'
        : '<p class="small muted">No open tasks to choose from. Add one to a goal first.</p>') +
      '<div class="btns"><button class="btn-primary" data-ok>Close the day</button><button class="btn-text" data-x>Cancel</button></div>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-ok]').onclick = async () => {
        const done = [...m.querySelectorAll('[data-cd-done]')].filter(c => c.checked).map(c => c.dataset.cdDone);
        const moves = [...m.querySelectorAll('[data-cd-mv]')].filter(x => done.indexOf(x.dataset.cdMv) < 0).map(x => ({ id: x.dataset.cdMv, day: x.value }));
        const fs = m.querySelector('#cd-first'), first = fs ? fs.value : '';
        closeModal();
        let nd = 0, nm = 0;
        try {
          for (const id of done) { await API.updateTask(id, { isDone: true }); nd++; }
          for (const mv of moves) { if (await scheduleUnit(mv.id, mv.day || null, true)) nm++; }
          if (first && done.indexOf(first) < 0) { const mv = moves.find(x => x.id === first); if (!mv || mv.day !== tomorrow) await scheduleUnit(first, tomorrow, true); }
        } catch (e) { toast('Could not finish closing the day: ' + errMsg(e)); }
        S.set.lastCloseDay = S.today; S.set.firstTask = first && done.indexOf(first) < 0 ? { day: tomorrow, id: first } : null;
        await saveSettings(); await hardReload();
        toast('Day closed: ' + nd + ' ticked, ' + nm + ' moved.' + (S.set.firstTask ? ' Tomorrow starts with "' + (S.idx[first] ? S.idx[first].title : 'your task') + '".' : ''));
      };
    });
  }
  function bulkDialog(pid) {
    const g = goal(pid);
    openModal('<h3>Paste a list of tasks</h3><p class="small muted">One task per line. End a line with a time such as "45m" or "2h" to set its estimate.</p>' +
      '<textarea id="bk" rows="8" placeholder="Unit 1 vocabulary 45m&#10;Listening practice 30m&#10;Mock exam 2h" autofocus></textarea>' +
      (g.milestones.length ? '<label class="f" style="margin-top:8px">Milestone<select id="bk-ms"><option value="">no milestone</option>' + g.milestones.map(x => '<option value="' + h(x.id) + '">' + h(x.title) + '</option>').join('') + '</select></label>' : '') +
      '<label class="row small" style="margin-top:8px"><input type="checkbox" id="bk-plan" checked /> Then plan them onto days for me</label>' +
      '<div class="btns"><button class="btn-primary" data-ok>Add tasks</button><button class="btn-text" data-x>Cancel</button></div>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-ok]').onclick = async () => {
        const lines = m.querySelector('#bk').value.split('\n').map(s => s.replace(/^\s*[-*•\d.)]*\s*/, '').trim()).filter(Boolean);
        if (!lines.length) { toast('Type or paste at least one task.'); return; }
        const msEl = m.querySelector('#bk-ms'), msId = msEl ? msEl.value : '', doPlan = m.querySelector('#bk-plan').checked;
        closeModal();
        let n = 0;
        for (const line of lines) {
          const mt = /\s+(\d+(?:[.,]\d+)?)\s*(m|min|mins|h|hr|hrs)$/i.exec(line);
          const minutes = mt ? parseFloat(mt[1].replace(',', '.')) * (/^h/i.test(mt[2]) ? 60 : 1) : 0;
          if (await createTask({ title: mt ? line.slice(0, mt.index).trim() : line, projectId: pid, minutes, milestoneId: msId, quiet: true })) n++;
        }
        await hardReload();
        toast(n + ' task' + (n === 1 ? '' : 's') + ' added.');
        if (doPlan && n) planGoal(pid);
      };
    });
  }
  function repeatDialog(pid) {
    const g = goal(pid), order = [1, 2, 3, 4, 5, 6, 0];
    openModal('<h3>Repeating block</h3><p class="small muted">Creates a task that comes back on the days you choose, for example a study session.</p><form id="rp">' +
      '<label class="f">Title<input type="text" id="rp-title" required placeholder="Spanish study session" autofocus /></label>' +
      '<label class="f">Minutes per session<input type="number" id="rp-min" min="5" step="5" value="45" /></label>' +
      '<div class="f"><span class="small" style="font-weight:600">On these days</span><div class="wd">' + order.map(d => '<label><input type="checkbox" data-wd="' + d + '"' + ([1, 3, 5].indexOf(d) >= 0 ? ' checked' : '') + ' />' + h(fmtDay(addDays('2024-01-07', d), { weekday: 'short' })) + '</label>').join('') + '</div></div>' +
      (g.deadline ? '<p class="small muted">It stops repeating at the goal deadline (' + h(fmtDay(g.deadline)) + ').</p>' : '') +
      '<div class="btns"><button class="btn-primary" type="submit">Create</button><button class="btn-text" type="button" data-x>Cancel</button></div></form>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('#rp').onsubmit = async e => {
        e.preventDefault();
        const title = m.querySelector('#rp-title').value.trim(); if (!title) return;
        const days = Array.prototype.slice.call(m.querySelectorAll('[data-wd]')).filter(c => c.checked).map(c => +c.dataset.wd);
        if (!days.length) { toast('Pick at least one day.'); return; }
        let first = S.today; while (days.indexOf(parseDay(first).getDay()) < 0) first = addDays(first, 1);
        const minutes = +m.querySelector('#rp-min').value || 0;
        closeModal();
        try {
          if (typeof API.addTaskRepeatCfg !== 'function') throw new Error('Your Super Productivity version does not support repeating blocks from plugins.');
          const id = resolveProjectId(await API.addTask({ title, projectId: pid, timeEstimate: Math.round(minutes * 60000), dueDay: first, isIgnoreShortSyntax: true }));
          if (!id) throw new Error('Super Productivity did not return a task id.');
          const sch = { quickSetting: 'CUSTOM', repeatCycle: 'WEEKLY', repeatEvery: 1, startDate: first };
          WD.forEach((n, i) => { sch[n] = days.indexOf(i) >= 0; });
          if (g.deadline && g.deadline >= first) sch.repeatUntilDay = g.deadline;
          try {
            await API.addTaskRepeatCfg(id, sch);
          } catch (repErr) {
            await hardReload();
            toast('The task was created for ' + fmtDay(first) + ', but repeating failed: ' + errMsg(repErr));
            return;
          }
          await hardReload();
          toast('Repeating block created, starting ' + fmtDay(first) + '.');
        } catch (err) { await hardReload(); toast('Could not set up the repeat: ' + errMsg(err)); }
      };
    });
  }
  async function completeGoal(pid) {
    const g = goal(pid), p = projectById(pid); if (g.completed) return;
    g.completed = true; g.completedOn = S.today;
    if (!(await saveGoal(pid))) { g.completed = false; delete g.completedOn; return; }
    render();
    celebrate();
    toast('Goal completed: "' + (p ? p.title : '') + '". Well done!', { label: 'Undo', fn: async () => { const gg = goal(pid); gg.completed = false; delete gg.completedOn; if (await saveGoal(pid)) render(); } });
  }
  function goalMenu(pid) {
    const p = projectById(pid); if (!p) return;
    const g = goal(pid), st = status(pid), mt = g.measure.type;
    openModal('<h3>' + h(p.title) + '</h3><div class="small muted">' + st.pct + '% done · ' + fmtVal(g, st.value) + ' / ' + fmtVal(g, st.total) + ' ' + h(unitLabel(g)) + (st.daysLeft != null ? ' · ' + (st.daysLeft < 0 ? 'deadline passed' : st.daysLeft + ' days left') : '') + '</div>' +
      '<div class="gm-grid">' +
        '<button class="btn-primary" data-k="done">' + ic('trophy') + ' Goal completed</button>' +
        '<button class="btn-text" data-k="open">' + ic('target') + ' Open the full goal page</button>' +
        '<button class="btn-text" data-k="task">' + ic('plus') + ' Add a task for today</button>' +
        (mt === 'hours' ? '<button class="btn-text" data-k="log">' + ic('clock') + ' Log time I worked</button>' : '') +
        '<button class="btn-text" data-k="plan">' + ic('sparkles') + ' Plan the open tasks for me</button>' +
        '<button class="btn-text" data-k="next">' + ic('calendar') + ' Schedule the next step</button>' +
        '<button class="btn-text" data-k="park">' + ic('clock') + ' Park it (pause for now)</button>' +
        '<button class="btn-text" data-k="arch">' + ic('inbox') + ' Archive it</button>' +
        '<button class="btn-text" data-k="nogoal">' + ic('x') + ' Not a goal (hide)</button></div>' +
      '<form class="gm-sec" id="gm-form"><div class="gm-row">' +
        '<label class="f">Deadline<input type="date" id="gm-dl" value="' + h(g.deadline || '') + '" /></label>' +
        '<label class="f">Priority<select id="gm-pri">' + [1, 2, 3].map(k => '<option value="' + k + '"' + (g.priority === k ? ' selected' : '') + '>' + PRI[k] + '</option>').join('') + '</select></label>' +
        (mt !== 'tasks' ? '<label class="f">Total (' + h(unitLabel(g)) + ')<input type="number" id="gm-total" min="0" step="any" value="' + (+g.measure.total || 0) + '" /></label>' : '') +
        '<label class="f">Per week (' + h(unitLabel(g)) + ')<input type="number" id="gm-week" min="0" step="any" value="' + (+g.measure.weekly || 0) + '" /></label>' +
        '<button class="btn-primary" type="submit">Save</button></div></form>' +
      '<form class="gm-sec" id="gm-ms"><div class="gm-row"><label class="f">New checkpoint (milestone)<input type="text" id="gm-ms-t" placeholder="For example: first mock exam" required /></label>' +
        '<label class="f">Date<input type="date" id="gm-ms-d" required /></label><button class="btn-text" type="submit">Add</button></div></form>' +
      '<div class="btns"><span class="spacer"></span><button class="btn-text" data-x>Close</button></div>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      const el = { dataset: { id: pid } };
      const run = { done: () => completeGoal(pid), open: () => acts['open-goal'](el), task: () => dayDialog(S.today, pid), log: () => logGoalDialog(pid), plan: () => planGoal(pid), next: () => nextStep(pid), park: () => acts['toggle-park'](el), arch: () => acts['archive-goal'](el), nogoal: () => acts['not-a-goal'](el) };
      m.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => { closeModal(); run[b.dataset.k](); }; });
      m.querySelector('#gm-form').onsubmit = async e => {
        e.preventDefault();
        const dl = m.querySelector('#gm-dl').value;
        if (dl && !validDay(dl)) { toast('That date does not look right.'); return; }
        const num = id => { const i = m.querySelector(id); if (!i) return null; const v = parseFloat(i.value); return isNaN(v) || v < 0 ? 0 : v; };
        g.deadline = dl || ''; g.priority = +m.querySelector('#gm-pri').value || 2;
        const tot = num('#gm-total'); if (tot != null) g.measure.total = tot;
        g.measure.weekly = num('#gm-week') || 0;
        closeModal();
        if (await saveGoal(pid)) { render(); toast('Saved.'); }
      };
      m.querySelector('#gm-ms').onsubmit = async e => {
        e.preventDefault();
        const t = m.querySelector('#gm-ms-t').value.trim(), d = m.querySelector('#gm-ms-d').value;
        if (!t || !validDay(d)) { toast('Give the checkpoint a name and a date.'); return; }
        g.milestones.push({ id: uid(), title: t, date: d });
        closeModal();
        if (await saveGoal(pid)) { render(); toast('Checkpoint added for ' + fmtDay(d) + '.'); }
      };
    });
  }
  function logGoalDialog(pid) {
    const p = projectById(pid); if (!p) return;
    const ts = (S.leaves[pid] || []).filter(t => !t.isDone && !t._arch);
    if (!ts.length) { toast('This goal has no open task to log time on. Add a task first.'); dayDialog(S.today, pid); return; }
    const st = status(pid), nx = st.next, pref = nx ? (nx.kind === 'parent' && nx.subs.find(q => !q.isDone) ? nx.subs.find(q => !q.isDone).id : nx.id) : ts[0].id;
    openModal('<h3>Log time: ' + h(p.title) + '</h3><p class="small muted" style="margin-top:0">Worked without the timer? Add the time here and your progress moves.</p>' +
      '<label class="f">On which task<select id="lg-task">' + ts.map(t => '<option value="' + h(t.id) + '"' + (t.id === pref ? ' selected' : '') + '>' + h(t.title) + '</option>').join('') + '</select></label>' +
      '<div class="f" style="margin-bottom:6px">How long</div><div class="lg-mins">' + [15, 30, 45, 60, 90, 120, 180].map(n => '<button class="btn-text" data-m="' + n + '">' + fmtMin(n) + '</button>').join('') + '</div>' +
      '<form id="lg-form" class="gm-row"><label class="f">Or type the minutes<input type="number" id="lg-min" min="1" step="1" placeholder="50" /></label><button class="btn-primary" type="submit">Log</button><button class="btn-text" type="button" data-x>Close</button></form>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      const go = n => { const id = m.querySelector('#lg-task').value; closeModal(); logTime(id, n); };
      m.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => go(+b.dataset.m); });
      m.querySelector('#lg-form').onsubmit = e => { e.preventDefault(); const n = parseInt(m.querySelector('#lg-min').value, 10); if (!(n > 0)) { toast('Type how many minutes.'); return; } go(n); };
    });
  }
  function todayCustomDialog() {
    const tv = tview(), ck = (k, label) => '<label class="ck"><input type="checkbox" data-h="' + k + '"' + (tv.hide[k] ? '' : ' checked') + ' /> ' + label + '</label>';
    openModal('<h3>What the Today page shows</h3>' + ck('habits', 'Daily habits strip') + ck('dl', 'Next deadlines') + ck('goals', 'Goal cards with progress') + ck('done', 'Completed and parked goals') + ck('review', 'Weekly review reminder') +
      '<label class="ck"><input type="checkbox" id="tv-c"' + (tv.compact ? ' checked' : '') + ' /> Compact goal cards (less detail)</label>' +
      '<label class="f" style="margin-top:8px">Sort goals by<select id="tv-s"><option value="priority">Priority</option><option value="deadline">Nearest deadline</option><option value="progress">Least done first</option></select></label>' +
      '<div class="btns"><button class="btn-primary" data-s>Save</button><button class="btn-text" data-x>Cancel</button></div>', m => {
      m.querySelector('#tv-s').value = tv.sort;
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-s]').onclick = async () => {
        m.querySelectorAll('[data-h]').forEach(c => { tv.hide[c.dataset.h] = !c.checked; });
        tv.compact = m.querySelector('#tv-c').checked; tv.sort = m.querySelector('#tv-s').value;
        closeModal(); await saveSettings(); render();
      };
    });
  }
  function dayLimitDialog() {
    const base = baseLimitFor(S.today), cur = limitFor(S.today);
    const hasOv = !!(S.set.dayLimitOverride && S.set.dayLimitOverride.day === S.today);
    const presets = [[0, 'Rest day (0m)'], [30, '30m'], [60, '1h'], [90, '1h 30m'], [120, '2h'], [180, '3h']];
    openModal('<h3>Today\'s time limit</h3>' +
      '<p class="small muted" style="margin-top:0">Change your limit for <b>today only</b> (for example, a sick day, travel, or exam day). Tomorrow goes back to your normal ' + fmtMin(base) + ' limit.</p>' +
      '<div class="lg-mins">' + presets.map(x => '<button type="button" class="' + (cur === x[0] ? 'btn-primary' : 'btn-text') + '" data-dl-m="' + x[0] + '">' + h(x[1]) + '</button>').join('') + '</div>' +
      '<form id="dl-form" class="gm-row"><label class="f">Or type minutes for today<input type="number" id="dl-min" min="0" step="15" value="' + cur + '" /></label>' +
      '<button class="btn-primary" type="submit">Apply today</button>' +
      (hasOv ? '<button class="btn-text" type="button" data-dl-reset>Reset (' + fmtMin(base) + ')</button>' : '') +
      '<button class="btn-text" type="button" data-x>Close</button></form>', m => {
      const setTodayLimit = async mins => {
        mins = Math.max(0, Math.round(mins));
        S.set.dayLimitOverride = mins === base ? null : { day: S.today, min: mins };
        closeModal();
        if (await saveSettings()) {
          render();
          toast(S.set.dayLimitOverride ? 'Today\'s limit set to ' + fmtMin(mins) + '. Tomorrow stays ' + fmtMin(base) + '.' : 'Today\'s limit reset to normal (' + fmtMin(base) + ').');
        }
      };
      m.querySelector('[data-x]').onclick = closeModal;
      const rst = m.querySelector('[data-dl-reset]');
      if (rst) rst.onclick = () => setTodayLimit(base);
      m.querySelectorAll('[data-dl-m]').forEach(b => { b.onclick = () => setTodayLimit(+b.dataset.dlM); });
      m.querySelector('#dl-form').onsubmit = e => {
        e.preventDefault();
        const v = parseInt(m.querySelector('#dl-min').value, 10);
        if (isNaN(v) || v < 0) { toast('Type 0 or more minutes.'); return; }
        setTodayLimit(v);
      };
    });
  }
  function nextStep(pid) {
    const st = status(pid);
    if (st.backlog.length) { moveDialog(st.backlog[0].id); return; }
    S.tab = 'goals'; S.openGoalId = pid; render();
    setTimeout(() => { const i = document.getElementById('qa-title'); if (i) { i.focus(); i.scrollIntoView && i.scrollIntoView({ block: 'center' }); } }, 50);
    toast('This goal has no open tasks. Add the next step here.');
  }

  // ---------- backup, restore, markdown export & diagnostics ----------
  function buildBackupPayload() {
    const goals = {}, projectNames = {};
    Object.keys(S.goals).forEach(pid => {
      goals[pid] = S.goals[pid];
      const p = projectById(pid);
      if (p) projectNames[pid] = p.title;
    });
    const out = { schema: 'goals-calendar-backup-v1', pluginVersion: VERSION, exportedAt: new Date().toISOString(), today: S.today, settings: S.set, goals, projectNames };
    if (IS_STANDALONE) {
      try { const raw = localStorage.getItem('gc_web_db_v1'); if (raw) out.standaloneDb = JSON.parse(raw); } catch (e) { /* ignore */ }
    }
    return out;
  }
  function parseBackup(text) {
    let o;
    try { o = JSON.parse(String(text || '').trim()); } catch (e) { throw new Error('That file is not valid JSON.'); }
    if (!o || typeof o !== 'object' || !o.goals || typeof o.goals !== 'object') throw new Error('This does not look like a Goals & Calendar backup file.');
    const hasWebDb = !!(IS_STANDALONE && o.standaloneDb && Array.isArray(o.standaloneDb.projects) && Array.isArray(o.standaloneDb.tasks));
    const projList = hasWebDb ? o.standaloneDb.projects : S.projects;
    const mapped = [], unmatched = [];
    Object.keys(o.goals).forEach(pid => {
      const raw = o.goals[pid];
      if (!raw || typeof raw !== 'object') return;
      let target = projList.find(p => p.id === pid) || null;
      let matchBy = 'id';
      if (!target && o.projectNames && o.projectNames[pid]) {
        const want = String(o.projectNames[pid]).trim().toLowerCase();
        target = projList.find(p => p.title && p.title.trim().toLowerCase() === want) || null;
        if (target) matchBy = 'title';
      }
      if (target) mapped.push({ pid: target.id, title: target.title, matchBy, goal: normGoal(raw) });
      else unmatched.push({ pid, title: (o.projectNames && o.projectNames[pid]) || pid });
    });
    const hasSettings = !!(o.settings && typeof o.settings === 'object');
    return { raw: o, hasSettings, hasWebDb, settings: hasSettings ? o.settings : null, mapped, unmatched };
  }
  function triggerDownload(filename, text) {
    try {
      const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename; a.style.display = 'none';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 5000);
      return true;
    } catch (e) { return false; }
  }
  function backupExportDialog() {
    if (!S.dataOk) { toast('Your data has not finished loading yet.'); return; }
    const json = JSON.stringify(buildBackupPayload(), null, 2);
    const fname = 'goals-calendar-backup-' + S.today + '.json';
    const downloaded = triggerDownload(fname, json);
    openModal('<h3>Backup ready</h3>' +
      '<p class="small muted">' + (downloaded ? 'Downloaded <b>' + h(fname) + '</b>. You can also copy the backup text below in case your browser blocked the file download.' : 'Could not trigger an automatic file download here. Copy the JSON below and save it as a .json file.') + '</p>' +
      '<textarea id="bk-out" class="backup-ta" readonly aria-label="Backup JSON">' + h(json) + '</textarea>' +
      '<div class="btns"><button class="btn-primary" data-copy>' + ic('list') + ' Copy JSON</button><button class="btn-text" data-dl>' + ic('download') + ' Download again</button><span class="spacer"></span><button class="btn-text" data-x>Close</button></div>' +
      '<div class="small muted" id="bk-status" role="status" style="margin-top:6px"></div>', m => {
      const ta = m.querySelector('#bk-out'), st = m.querySelector('#bk-status');
      ta.onfocus = () => ta.select();
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-dl]').onclick = () => { triggerDownload(fname, json); st.textContent = 'Download triggered: ' + fname; };
      m.querySelector('[data-copy]').onclick = async () => {
        const ok = await copyText(json, ta);
        st.textContent = ok ? 'Copied to clipboard.' : 'Selected — press Ctrl+C to copy.';
      };
    });
  }
  function backupRestoreDialog() {
    if (!S.dataOk) { toast('Reload the view first before restoring a backup.'); return; }
    openModal('<h3>Restore backup</h3><p class="small muted">Choose a backup .json file or paste its contents below. Nothing is overwritten until you check the preview and press Restore.</p>' +
      '<label class="f">Pick backup file<input type="file" id="rs-file" accept=".json,application/json" /></label>' +
      '<label class="f">Or paste backup JSON<textarea id="rs-in" class="backup-ta" placeholder="{ &quot;schema&quot;: &quot;goals-calendar-backup-v1&quot;, ... }"></textarea></label>' +
      '<div id="rs-prev"></div>' +
      '<div class="btns"><button class="btn-primary" data-check>Check backup</button><button class="btn-text" data-x>Cancel</button></div>', m => {
      const inp = m.querySelector('#rs-in'), file = m.querySelector('#rs-file'), prev = m.querySelector('#rs-prev'), btn = m.querySelector('[data-check]');
      let parsed = null;
      m.querySelector('[data-x]').onclick = closeModal;
      const reset = () => { parsed = null; prev.innerHTML = ''; btn.textContent = 'Check backup'; };
      inp.oninput = reset;
      file.onchange = () => {
        reset();
        const f = file.files && file.files[0]; if (!f) return;
        const reader = new FileReader();
        reader.onload = () => { inp.value = String(reader.result || ''); };
        reader.readAsText(f);
      };
      btn.onclick = async () => {
        if (!parsed) {
          try { parsed = parseBackup(inp.value); } catch (e) { prev.innerHTML = '<p class="danger small" role="alert">' + h(errMsg(e)) + '</p>'; return; }
          prev.innerHTML = '<div class="fc yes"><div class="fc-h">' + ic('check') + ' Backup valid</div>' +
            '<div>Settings: <b>' + (parsed.hasSettings ? 'included' : 'not included') + '</b></div>' +
            (parsed.hasWebDb ? '<div>Browser projects &amp; tasks: <b>' + parsed.raw.standaloneDb.projects.filter(p => p.id !== 'INBOX_PROJECT').length + ' projects, ' + parsed.raw.standaloneDb.tasks.length + ' tasks</b></div>' : '') +
            '<div>Goals matched to current projects: <b>' + parsed.mapped.length + '</b>' + (parsed.mapped.length ? ' (' + parsed.mapped.map(x => h(x.title)).join(', ') + ')' : '') + '</div>' +
            (parsed.unmatched.length ? '<div class="warn" style="margin-top:4px">' + parsed.unmatched.length + ' goal(s) in the backup do not match any project in Super Productivity and will be skipped: ' + parsed.unmatched.map(x => h(x.title)).join(', ') + '.</div>' : '') + '</div>';
          btn.textContent = 'Restore now';
          return;
        }
        const ok = await confirmBox('Restore backup?', 'This will overwrite your current plugin settings and ' + parsed.mapped.length + ' matched goal(s).');
        if (!ok) return;
        if (parsed.hasWebDb) {
          try { localStorage.setItem('gc_web_db_v1', JSON.stringify(parsed.raw.standaloneDb)); } catch (e) { /* ignore */ }
          await loadActive(); await loadArchive();
        }
        if (parsed.hasSettings) {
          S.set = Object.assign({}, DEF_SET, parsed.settings);
          if (!S.set.reviewNotes || typeof S.set.reviewNotes !== 'object') S.set.reviewNotes = {};
          S.set.reminders = Object.assign({ on: true, morning: '09:00', evening: '20:00' }, S.set.reminders || {});
          S.set.todayView = Object.assign({ sort: 'priority', compact: false, hide: {} }, S.set.todayView || {});
          await saveSettings();
        }
        let n = 0;
        for (const item of parsed.mapped) {
          S.goals[item.pid] = item.goal;
          delete S.broken[item.pid];
          if (await saveGoal(item.pid)) n++;
        }
        buildIndex(); S.sig = signature(); render();
        toast('Backup restored: settings' + (parsed.hasSettings ? ' updated' : ' unchanged') + ', ' + n + ' goal' + (n === 1 ? '' : 's') + ' restored.');
      };
    });
  }
  function buildMarkdownSummary() {
    const lines = ['# Goals & Calendar Summary (' + S.today + ')', ''];
    const ps = goalProjects();
    if (!ps.length) { lines.push('_No active goals yet._'); return lines.join('\n'); }
    ps.forEach(p => {
      const st = status(p.id), g = st.g, ul = unitLabel(g);
      lines.push('## ' + p.title + ' (' + st.pct + '% · ' + (g.completed ? 'Achieved' : g.paused ? 'Parked' : st.state) + ')');
      if (g.why) lines.push('- **Why:** ' + g.why);
      lines.push('- **Progress:** ' + fmtVal(g, st.value) + ' / ' + (st.total ? fmtVal(g, st.total) : '?') + ' ' + ul + (st.expected != null && !g.completed ? ' (expected ' + st.expected + '%)' : ''));
      if (g.deadline) lines.push('- **Deadline:** ' + g.deadline + (st.daysLeft != null && !g.completed ? ' (' + st.daysLeft + ' days left)' : ''));
      if (st.weekTarget) lines.push('- **This week:** ' + fmtVal(g, st.weekVal) + ' / ' + fmtVal(g, st.weekTarget) + ' ' + ul);
      if (st.fc && st.fc.v !== 'early') lines.push('- **Forecast:** ' + FC_LABEL[st.fc.v] + (st.fc.projDay ? ' (projected ' + st.fc.projDay + ', pace ' + (Math.round(st.fc.perWeek * 10) / 10) + ' ' + ul + '/wk)' : ''));
      if (g.milestones.length) {
        lines.push('- **Milestones:** ' + g.milestones.map(m => (m.done ? '[x] ' : '[ ] ') + m.title + (m.date ? ' (' + m.date + ')' : '')).join('; '));
      }
      if (st.next) lines.push('- **Next step:** ' + st.next.t.title + ' (' + st.next.day + ')');
      lines.push('');
    });
    return lines.join('\n');
  }
  function markdownDialog() {
    const md = buildMarkdownSummary();
    openModal('<h3>Markdown summary</h3><p class="small muted">Copy this clean text report for your notes, journal, or an AI coach.</p>' +
      '<textarea id="md-out" class="backup-ta" readonly aria-label="Markdown summary">' + h(md) + '</textarea>' +
      '<div class="btns"><button class="btn-primary" data-copy>' + ic('list') + ' Copy summary</button><span class="spacer"></span><button class="btn-text" data-x>Close</button></div>' +
      '<div class="small muted" id="md-status" role="status" style="margin-top:6px"></div>', m => {
      const ta = m.querySelector('#md-out'), st = m.querySelector('#md-status');
      ta.onfocus = () => ta.select();
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-copy]').onclick = async () => {
        const ok = await copyText(md, ta);
        st.textContent = ok ? 'Copied to clipboard.' : 'Selected — press Ctrl+C to copy.';
      };
    });
  }
  async function diagnosticsDialog() {
    const checks = [
      ['getDayContext (late-night day)', typeof API.getDayContext === 'function'],
      ['addProject (create goals)', typeof API.addProject === 'function'],
      ['updateProject (goal colours)', typeof API.updateProject === 'function'],
      ['addTaskRepeatCfg (repeating blocks)', typeof API.addTaskRepeatCfg === 'function'],
      ['startTracking (timer button)', typeof API.startTracking === 'function'],
      ['getAppState (repeat capacity)', typeof API.getAppState === 'function'],
      ['listSyncedDataKeys (storage keys)', typeof API.listSyncedDataKeys === 'function'],
      ['notify (reminders)', typeof API.notify === 'function'],
    ];
    const brokenIds = Object.keys(S.broken);
    let extraKeys = null;
    if (typeof API.listSyncedDataKeys === 'function') {
      try {
        const keys = await API.listSyncedDataKeys('goal_');
        const known = {}; S.projects.forEach(p => { known[goalKey(p.id)] = 1; });
        extraKeys = (keys || []).filter(k => !known[k]);
      } catch (e) { extraKeys = null; }
    }
    openModal('<h3>Health &amp; self-check</h3>' +
      '<div class="diag-list">' +
      '<div class="diag-row"><span>Plugin version</span><b>v' + h(VERSION) + '</b></div>' +
      '<div class="diag-row"><span>Logical today</span><b>' + h(S.today) + (S.dayDiff ? ' (offset ' + Math.round(S.dayDiff / 3600000) + 'h)' : '') + '</b></div>' +
      '<div class="diag-row"><span>Loaded data</span><b>' + goalProjects().length + ' goals · ' + S.tasks.length + ' active · ' + S.archived.length + ' archived</b></div>' +
      '<div class="diag-row"><span>Storage safety</span><span class="' + (S.dataOk && !brokenIds.length ? 'diag-ok' : 'diag-bad') + '">' + (S.dataOk ? (brokenIds.length ? brokenIds.length + ' broken goal key(s)' : 'All OK') : 'Load failed') + '</span></div>' +
      (extraKeys && extraKeys.length ? '<div class="diag-row"><span>Unused keys (deleted projects)</span><span><span class="diag-miss" style="margin-right:8px">' + extraKeys.length + '</span><button class="btn-text" style="min-height:26px;padding:0 9px;font-size:.78rem" data-clean-orphans>Clean up</button></span></div>' : '') +
      '</div><h4>Host app API capabilities</h4><div class="diag-list">' +
      checks.map(c => '<div class="diag-row"><span>' + h(c[0]) + '</span><span class="' + (c[1] ? 'diag-ok' : 'diag-miss') + '">' + (c[1] ? 'Available' : 'Not in this app build') + '</span></div>').join('') +
      '</div><div class="small muted" id="dg-status" role="status" style="margin-top:8px"></div>' +
      '<div class="btns"><button class="btn-text" data-test-clip>Test clipboard</button><button class="btn-text" data-test-rem>Test notification</button><button class="btn-text" data-refresh-arch>Reload archive</button><span class="spacer"></span><button class="btn-primary" data-x>Close</button></div>', m => {
      const st = m.querySelector('#dg-status');
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-test-clip]').onclick = async () => {
        const ok = await copyText('Goals & Calendar v' + VERSION + ' clipboard check OK');
        st.textContent = ok ? 'Clipboard works automatically.' : 'Automatic clipboard copy is blocked in this iframe — use Select text + Ctrl+C when copying.';
      };
      m.querySelector('[data-test-rem]').onclick = () => acts['test-reminder']();
      m.querySelector('[data-refresh-arch]').onclick = async () => { await hardReload(); st.textContent = 'Reloaded ' + S.archived.length + ' archived tasks.'; };
      const cleanBtn = m.querySelector('[data-clean-orphans]');
      if (cleanBtn && extraKeys && extraKeys.length) {
        cleanBtn.onclick = async () => {
          const ok = await confirmBox('Clean up unused data?', 'Remove ' + extraKeys.length + ' leftover goal record(s) whose Super Productivity project no longer exists?');
          if (!ok) return;
          let removed = 0;
          for (const k of extraKeys) {
            try { await API.persistDataSynced('', k); removed++; } catch (e) { /* skip */ }
          }
          toast('Cleaned up ' + removed + ' unused goal record' + (removed === 1 ? '' : 's') + '.');
        };
      }
    });
  }
