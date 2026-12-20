  // ---------- Phase 7: Built-In AI Coach (Weekly Review Brief, Big Task Breakdown, Optional BYOK Live Chat) ----------
  const AI_CFG_KEY = 'gc_ai_cfg_v1';
  const AI_PROVIDERS = {
    gemini: { label: 'Google Gemini', defModel: 'gemini-2.5-flash' },
    openrouter: { label: 'OpenRouter (many models)', defModel: 'google/gemini-2.5-flash' },
    claude: { label: 'Anthropic Claude', defModel: 'claude-sonnet-4-20250514' },
  };
  function getAiCfg() {
    try {
      const o = JSON.parse(localStorage.getItem(AI_CFG_KEY) || '{}');
      const provider = AI_PROVIDERS[o.provider] ? o.provider : 'gemini';
      return { provider, apiKey: String(o.apiKey || '').trim(), model: String(o.model || AI_PROVIDERS[provider].defModel).trim() };
    } catch (e) { return { provider: 'gemini', apiKey: '', model: AI_PROVIDERS.gemini.defModel }; }
  }
  function saveAiCfg(cfg) {
    try { localStorage.setItem(AI_CFG_KEY, JSON.stringify({ provider: cfg.provider, apiKey: cfg.apiKey, model: cfg.model })); return true; }
    catch (e) { return false; }
  }

  function buildAiLiveContext() {
    const wr = weekRange(S.today);
    const lines = ['Today: ' + S.today + ' | Weekday limit: ' + S.set.dailyLimitMin + 'm | Weekend limit: ' + S.set.weekendLimitMin + 'm'];
    const ps = goalProjects().filter(p => !goal(p.id).completed && !goal(p.id).paused);
    lines.push('Active goals (' + ps.length + '):');
    ps.forEach(p => {
      const st = status(p.id), g = st.g, ul = unitLabel(g);
      lines.push('- "' + p.title + '" [' + st.pct + '% | ' + fmtVal(g, st.value) + '/' + fmtVal(g, st.total) + ' ' + ul +
        (g.deadline ? ' | deadline ' + g.deadline : '') +
        (st.weekTarget ? ' | week ' + fmtVal(g, st.weekVal) + '/' + fmtVal(g, st.weekTarget) + ' ' + ul : '') +
        (st.fc && st.fc.projDay ? ' | forecast ' + st.fc.v + ' (' + st.fc.projDay + ')' : '') +
        (st.overdueCount ? ' | ' + st.overdueCount + ' overdue' : '') + ']');
    });
    const od = S.units.filter(u => u.open && !u.arch && u.day && u.day < S.today);
    if (od.length) {
      lines.push('Slipped / overdue tasks (' + od.length + '):');
      od.slice(0, 12).forEach(u => { const p = u.pid && projectById(u.pid); lines.push('  * "' + u.t.title + '" (was ' + u.day + (p ? ', goal: ' + p.title : '') + ')'); });
    }
    const nt = (S.set.reviewNotes && S.set.reviewNotes[wr[0]]) || {};
    if (nt.good || nt.bad || nt.next) {
      lines.push('My notes this week: good="' + (nt.good || '') + '" | got_in_way="' + (nt.bad || '') + '" | change="' + (nt.next || '') + '"');
    }
    return lines.join('\n');
  }

  function weeklyAiBrief() {
    return [
      'You are my honest, practical goal coach. Review my last 7 days using my REAL data below, tell me plainly what is working and what is off-course, and propose concrete schedule/target tweaks.',
      '',
      buildAiLiveContext(),
      '',
      'Give me:',
      '1. A short, honest 3-bullet diagnosis (no fluff).',
      '2. Up to 6 concrete actions inside ONE JSON block in this exact format so I can import them directly:',
      '',
      '```json',
      '{',
      '  "summary": "Two plain sentences summarizing the week and the main fix.",',
      '  "actions": [',
      '    { "type": "reschedule", "task": "exact task title", "day": "YYYY-MM-DD" },',
      '    { "type": "add_task", "goal": "exact goal title", "title": "concrete 30-min next step", "minutes": 30, "day": "YYYY-MM-DD" },',
      '    { "type": "set_weekly", "goal": "exact goal title", "weekly": 6 },',
      '    { "type": "set_deadline", "goal": "exact goal title", "deadline": "YYYY-MM-DD" }',
      '  ]',
      '}',
      '```',
      '',
      'Keep every suggested date >= ' + S.today + ' and respect my daily limits.'
    ].join('\n');
  }

  function matchGoalByNameOrId(ref) {
    const q = String(ref || '').trim().toLowerCase();
    if (!q) return null;
    return goalProjects().find(p => p.id.toLowerCase() === q || p.title.toLowerCase() === q) ||
      goalProjects().find(p => p.title.toLowerCase().includes(q)) || null;
  }
  function matchUnitByNameOrId(ref) {
    const q = String(ref || '').trim().toLowerCase();
    if (!q) return null;
    return S.units.find(u => u.open && !u.arch && (u.id.toLowerCase() === q || u.t.title.toLowerCase() === q)) ||
      S.units.find(u => u.open && !u.arch && u.t.title.toLowerCase().includes(q)) || null;
  }

  function parseAiAdjustments(text) {
    const raw = String(text || '');
    const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('Could not find a JSON block { ... } in the reply.');
    let o;
    try { o = JSON.parse(raw.slice(a, b + 1).replace(/[“”]/g, '"')); }
    catch (e) { throw new Error('The JSON block looks incomplete or damaged. Ask the AI to write the JSON again.'); }
    const list = Array.isArray(o.actions) ? o.actions : [];
    const actions = [];
    list.slice(0, 20).forEach(x => {
      if (!x || typeof x !== 'object') return;
      const tp = String(x.type || '').toLowerCase();
      if (tp === 'reschedule') {
        const u = matchUnitByNameOrId(x.task || x.taskId || x.title);
        const day = validDay(String(x.day || '')) ? String(x.day) : '';
        if (u && !u.timed && day) actions.push({ type: 'reschedule', id: u.id, title: u.t.title, day, desc: 'Move "' + u.t.title + '" → ' + fmtDay(day) });
      } else if (tp === 'add_task') {
        const p = matchGoalByNameOrId(x.goal || x.projectId);
        const title = String(x.title || '').trim();
        const mins = clamp(Math.round(+x.minutes || 30), 5, 360);
        const day = validDay(String(x.day || '')) ? String(x.day) : '';
        if (title) actions.push({ type: 'add_task', pid: p ? p.id : null, goalTitle: p ? p.title : 'Inbox', title, minutes: mins, day, desc: 'Add "' + title + '" (' + fmtMin(mins) + (p ? ', ' + p.title : '') + (day ? ', ' + fmtDay(day) : '') + ')' });
      } else if (tp === 'set_weekly') {
        const p = matchGoalByNameOrId(x.goal || x.projectId);
        const w = +x.weekly;
        if (p && isFinite(w) && w >= 0) actions.push({ type: 'set_weekly', pid: p.id, weekly: Math.round(w * 10) / 10, desc: 'Set weekly target for ' + p.title + ' → ' + (Math.round(w * 10) / 10) + ' ' + unitLabel(goal(p.id)) + '/wk' });
      } else if (tp === 'set_deadline') {
        const p = matchGoalByNameOrId(x.goal || x.projectId);
        const dl = validDay(String(x.deadline || '')) ? String(x.deadline) : '';
        if (p && dl) actions.push({ type: 'set_deadline', pid: p.id, deadline: dl, desc: 'Move deadline for ' + p.title + ' → ' + fmtDay(dl) });
      }
    });
    return { summary: String(o.summary || '').trim(), actions };
  }

  async function applyAiAdjustments(actions) {
    let n = 0;
    for (const a of actions) {
      if (a.type === 'reschedule') { if (await scheduleUnit(a.id, a.day, true)) n++; }
      else if (a.type === 'add_task') { if (await createTask({ title: a.title, projectId: a.pid, minutes: a.minutes, dueDay: a.day || null, quiet: true })) n++; }
      else if (a.type === 'set_weekly') { goal(a.pid).measure.weekly = a.weekly; if (await saveGoal(a.pid)) n++; }
      else if (a.type === 'set_deadline') { goal(a.pid).deadline = a.deadline; if (await saveGoal(a.pid)) n++; }
    }
    await hardReload();
    return n;
  }

  function weeklyAiDialog() {
    openModal('<h3>' + ic('sparkles') + ' AI weekly review</h3>' +
      '<div class="ai-step"><b>1. Copy your real week summary</b> and paste it into any AI chat (Claude, ChatGPT, Gemini…).</div>' +
      '<textarea id="wr-prompt" rows="6" readonly aria-label="Weekly review prompt">' + h(weeklyAiBrief()) + '</textarea>' +
      '<div class="btns" style="margin-top:8px"><button class="btn-primary" data-copy>' + ic('list') + ' Copy brief</button><button class="btn-text" data-sel>Select text</button><span class="small muted" id="wr-st" role="status"></span></div>' +
      '<div class="ai-step" style="margin-top:16px"><b>2. Optional: paste the AI\'s JSON suggestions</b> to preview and apply them in one click.</div>' +
      '<textarea id="wr-in" rows="5" placeholder="Paste the AI JSON reply here…"></textarea>' +
      '<div id="wr-prev"></div>' +
      '<div class="btns"><button class="btn-primary" data-check>Preview suggestions</button><button class="btn-text" data-x>Close</button></div>', m => {
      const pr = m.querySelector('#wr-prompt'), inp = m.querySelector('#wr-in'), prev = m.querySelector('#wr-prev'), chk = m.querySelector('[data-check]');
      let parsed = null;
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-sel]').onclick = () => { pr.focus(); pr.select(); m.querySelector('#wr-st').textContent = 'Selected. Press Ctrl+C.'; };
      m.querySelector('[data-copy]').onclick = async () => {
        const ok = await copyText(pr.value, pr);
        m.querySelector('#wr-st').textContent = ok ? 'Copied! Paste into your AI chat.' : 'Selected — press Ctrl+C to copy.';
      };
      inp.oninput = () => { parsed = null; prev.innerHTML = ''; chk.textContent = 'Preview suggestions'; };
      chk.onclick = async () => {
        if (parsed) {
          const picked = [...prev.querySelectorAll('[data-ai-act]')].filter(c => c.checked).map(c => parsed.actions[+c.dataset.aiAct]);
          closeModal();
          if (!picked.length) { toast('No changes selected.'); return; }
          const n = await applyAiAdjustments(picked);
          toast('Applied ' + n + ' AI suggestion' + (n === 1 ? '' : 's') + '.');
          return;
        }
        try { parsed = parseAiAdjustments(inp.value); }
        catch (e) { prev.innerHTML = '<p class="danger small">' + h(errMsg(e)) + '</p>'; return; }
        prev.innerHTML = '<div class="fc yes">' + (parsed.summary ? '<div style="margin-bottom:8px"><b>Summary:</b> ' + h(parsed.summary) + '</div>' : '') +
          (parsed.actions.length ? parsed.actions.map((a, i) => '<label class="ck"><input type="checkbox" data-ai-act="' + i + '" checked /> <span>' + h(a.desc) + '</span></label>').join('')
            : '<div class="small muted">No recognized actions found in the JSON (check exact goal/task titles).</div>') + '</div>';
        chk.textContent = parsed.actions.length ? 'Apply selected changes' : 'Preview suggestions';
        if (!parsed.actions.length) parsed = null;
      };
    });
  }

  // ---------- "Break Down This Scary Task" ----------
  function defaultBreakdownSteps(title, estMin) {
    const clean = String(title || 'this task').trim();
    const stepMin = clamp(Math.round(((estMin || 90) / 4) / 5) * 5, 15, 45);
    return [
      { title: 'Set up & outline: ' + clean, minutes: Math.min(20, stepMin) },
      { title: 'First focused block: ' + clean, minutes: stepMin },
      { title: 'Complete core part: ' + clean, minutes: stepMin },
      { title: 'Quick review & wrap up: ' + clean, minutes: Math.min(20, stepMin) },
    ];
  }
  function parseBreakdownSteps(text) {
    const raw = String(text || '').trim();
    if (!raw) return [];
    const a = raw.indexOf('['), b = raw.lastIndexOf(']');
    if (a >= 0 && b > a) {
      try {
        const arr = JSON.parse(raw.slice(a, b + 1));
        if (Array.isArray(arr) && arr.length) {
          return arr.filter(x => x && (typeof x === 'string' || x.title)).slice(0, 12).map(x => {
            if (typeof x === 'string') return { title: x.trim(), minutes: 25 };
            return { title: String(x.title).trim(), minutes: clamp(Math.round(+x.minutes || 25), 5, 180) };
          }).filter(x => x.title);
        }
      } catch (e) { /* fall through to line parsing */ }
    }
    return raw.split('\n').map(s => s.replace(/^\s*[-*•\d.)]+\s*/, '').trim()).filter(Boolean).slice(0, 12).map(line => {
      const mt = /[\s(]+(\d+(?:[.,]\d+)?)\s*(m|min|mins|h|hr|hrs)\)?$/i.exec(line);
      const minutes = mt ? clamp(Math.round(parseFloat(mt[1].replace(',', '.')) * (/^h/i.test(mt[2]) ? 60 : 1)), 5, 180) : 25;
      return { title: mt ? line.slice(0, mt.index).trim() : line, minutes };
    }).filter(x => x.title);
  }

  function breakdownTaskDialog(id) {
    const u = S.unitById[id]; if (!u) return;
    const steps = defaultBreakdownSteps(u.t.title, u.min);
    const asLines = steps.map(s => s.title + ' ' + s.minutes + 'm').join('\n');
    const aiP = 'Break down this scary task into 4 to 6 concrete, tiny 20-40 minute steps I can actually start today. Return one step per line ending in minutes (like "Read pages 1-8 25m"). Task: "' + u.t.title + '"' + (u.pid && projectById(u.pid) ? ' (Goal: ' + projectById(u.pid).title + ')' : '') + '.';
    openModal('<h3>' + ic('sparkles') + ' Break down: ' + h(u.t.title) + '</h3>' +
      '<p class="small muted" style="margin-top:0">Edit these small steps directly, or copy the AI prompt and paste back its list (one step per line with minutes).</p>' +
      '<textarea id="bd-lines" rows="6" autofocus>' + h(asLines) + '</textarea>' +
      '<div class="btns" style="margin-top:8px"><button type="button" class="btn-text" data-bd-ai>' + ic('list') + ' Copy AI breakdown prompt</button><span class="small muted" id="bd-st"></span></div>' +
      '<label class="ck" style="margin-top:8px"><input type="checkbox" id="bd-today" checked /> Schedule step #1 for today (put the rest in backlog)</label>' +
      '<div class="btns"><button class="btn-primary" data-ok>Create small tasks</button><button class="btn-text" data-x>Cancel</button></div>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-bd-ai]').onclick = async () => {
        const ok = await copyText(aiP);
        m.querySelector('#bd-st').textContent = ok ? 'Prompt copied! Paste the AI\'s steps into the box above.' : 'Could not copy automatically.';
      };
      m.querySelector('[data-ok]').onclick = async () => {
        const parsed = parseBreakdownSteps(m.querySelector('#bd-lines').value);
        if (!parsed.length) { toast('Add at least one step.'); return; }
        const firstToday = m.querySelector('#bd-today').checked;
        closeModal();
        let n = 0;
        for (let i = 0; i < parsed.length; i++) {
          const st = parsed[i];
          if (await createTask({ title: st.title, projectId: u.pid, minutes: st.minutes, dueDay: (i === 0 && firstToday) ? S.today : null, quiet: true })) n++;
        }
        await hardReload();
        toast('Created ' + n + ' small steps' + (firstToday ? ' — step 1 is ready on Today!' : '.'));
      };
    });
  }

  // ---------- Optional Live AI Side Chat (Bring Your Own Key — stored only in localStorage on this device) ----------
  async function callLiveAi(cfg, history) {
    const sys = 'You are a concise, honest personal goal coach inside the Goals & Calendar app. Answer in plain simple language.\n\nLIVE USER DATA:\n' + buildAiLiveContext() +
      '\n\nIf the user asks to change their schedule, add tasks, or adjust targets/deadlines, include ONE ```json ... ``` block with { "summary": "...", "actions": [...] } using types: reschedule, add_task, set_weekly, set_deadline.';
    if (cfg.provider === 'gemini') {
      const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(cfg.model || 'gemini-2.5-flash') + ':generateContent?key=' + encodeURIComponent(cfg.apiKey);
      const contents = history.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] }));
      const resp = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents }) });
      const data = await resp.json();
      if (!resp.ok) throw new Error((data.error && data.error.message) || ('HTTP ' + resp.status));
      return (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts || []).map(p => p.text || '').join('').trim();
    }
    if (cfg.provider === 'claude') {
      const resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: cfg.model || 'claude-sonnet-4-20250514', max_tokens: 1024, system: sys, messages: history.map(m => ({ role: m.role, content: m.text })) }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error((data.error && data.error.message) || ('HTTP ' + resp.status));
      return (data.content || []).map(c => c.text || '').join('').trim();
    }
    const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.apiKey },
      body: JSON.stringify({ model: cfg.model || 'google/gemini-2.5-flash', messages: [{ role: 'system', content: sys }].concat(history.map(m => ({ role: m.role, content: m.text }))) }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error((data.error && data.error.message) || ('HTTP ' + resp.status));
    return (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || '').trim();
  }

  let aiThread = [];
  function aiChatDialog() {
    const cfg = getAiCfg();
    const hasKey = !!cfg.apiKey;
    openModal('<div class="ai-chat-wrap"><div class="row" style="margin-bottom:8px"><h3 class="spacer" style="margin:0">' + ic('sparkles') + ' AI Coach</h3>' +
      '<button type="button" class="btn-text" data-ai-setup>' + (hasKey ? 'Key settings' : 'Add API key') + '</button>' +
      '<button type="button" class="btn-text" data-x>Close</button></div>' +
      '<div id="ai-setup" style="display:' + (hasKey ? 'none' : 'block') + ';margin-bottom:10px" class="card">' +
        '<div class="small muted" style="margin-bottom:8px">Optional: add your own API key (saved <b>only in this browser</b>, never synced) to chat live. Or use the free copy-paste tools below anytime.</div>' +
        '<div class="fields"><label class="f">Provider<select id="ai-prov">' + Object.keys(AI_PROVIDERS).map(k => '<option value="' + k + '"' + (cfg.provider === k ? ' selected' : '') + '>' + h(AI_PROVIDERS[k].label) + '</option>').join('') + '</select></label>' +
        '<label class="f">Model<input type="text" id="ai-mod" value="' + h(cfg.model) + '" /></label></div>' +
        '<label class="f" style="margin-top:8px">API key<input type="password" id="ai-key" value="' + h(cfg.apiKey) + '" placeholder="Paste key (stays only on this device)…" /></label>' +
        '<div class="btns" style="margin-top:8px"><button type="button" class="btn-primary" data-ai-save>Save key</button>' +
        '<button type="button" class="btn-text" data-ai-wr>Free copy-paste Weekly Review</button></div></div>' +
      '<div id="ai-msgs" class="ai-msgs"></div>' +
      '<form id="ai-send" class="focus-dump"><input type="text" id="ai-q" placeholder="Ask e.g. Can I reach B2 Spanish by June? Or reschedule my slipped tasks…" ' + (hasKey ? 'autofocus' : '') + ' /><button class="btn-primary" type="submit">Ask</button></form></div>', m => {
      const modalEl = m.closest ? m.closest('.modal') : m;
      if (modalEl) modalEl.classList.add('ai-modal');
      const setup = m.querySelector('#ai-setup'), msgs = m.querySelector('#ai-msgs'), prov = m.querySelector('#ai-prov'), mod = m.querySelector('#ai-mod');
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-ai-setup]').onclick = () => { setup.style.display = setup.style.display === 'none' ? 'block' : 'none'; };
      m.querySelector('[data-ai-wr]').onclick = () => { closeModal(); weeklyAiDialog(); };
      prov.onchange = () => { mod.value = AI_PROVIDERS[prov.value].defModel; };
      m.querySelector('[data-ai-save]').onclick = () => {
        saveAiCfg({ provider: prov.value, apiKey: m.querySelector('#ai-key').value.trim(), model: mod.value.trim() || AI_PROVIDERS[prov.value].defModel });
        setup.style.display = 'none';
        toast('AI Coach key saved on this device.');
      };
      const drawMsgs = () => {
        if (!aiThread.length) {
          msgs.innerHTML = '<div class="small muted" style="padding:12px">Ask anything about your real progress, deadlines, or workload. Your live goals and numbers are shared automatically.</div>';
          return;
        }
        msgs.innerHTML = aiThread.map((item, idx) => {
          let actHtml = '';
          if (item.role === 'assistant' && item.parsed && item.parsed.actions.length) {
            actHtml = '<div class="ai-act-box">' + item.parsed.actions.map(a => '<div class="small">• ' + h(a.desc) + '</div>').join('') +
              '<button type="button" class="btn-primary" style="margin-top:6px;min-height:30px;font-size:.82rem" data-ai-apply="' + idx + '">Apply ' + item.parsed.actions.length + ' change' + (item.parsed.actions.length === 1 ? '' : 's') + '</button></div>';
          }
          return '<div class="ai-bub ' + item.role + '"><div>' + h(item.text).replace(/\n/g, '<br>') + '</div>' + actHtml + '</div>';
        }).join('');
        msgs.querySelectorAll('[data-ai-apply]').forEach(b => {
          b.onclick = async () => {
            const it = aiThread[+b.dataset.aiApply];
            if (!it || !it.parsed) return;
            const n = await applyAiAdjustments(it.parsed.actions);
            b.disabled = true; b.textContent = 'Applied (' + n + ')';
            toast('Applied ' + n + ' AI change' + (n === 1 ? '' : 's') + '.');
          };
        });
        msgs.scrollTop = msgs.scrollHeight;
      };
      drawMsgs();
      m.querySelector('#ai-send').onsubmit = async e => {
        e.preventDefault();
        const curCfg = getAiCfg();
        const qIn = m.querySelector('#ai-q'), q = qIn.value.trim(); if (!q) return;
        if (!curCfg.apiKey) { setup.style.display = 'block'; toast('Add your API key first, or use the free copy-paste Weekly Review.'); return; }
        qIn.value = '';
        aiThread.push({ role: 'user', text: q });
        aiThread.push({ role: 'assistant', text: 'Thinking…' });
        drawMsgs();
        try {
          const reply = await callLiveAi(curCfg, aiThread.slice(0, -1));
          let parsed = null;
          try { parsed = parseAiAdjustments(reply); } catch (e2) { parsed = null; }
          aiThread[aiThread.length - 1] = { role: 'assistant', text: reply || '(empty response)', parsed };
        } catch (err) {
          aiThread[aiThread.length - 1] = { role: 'assistant', text: 'Could not reach AI provider: ' + errMsg(err) };
        }
        drawMsgs();
      };
    });
  }
