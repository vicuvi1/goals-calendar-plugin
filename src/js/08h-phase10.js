  // ---------- Phase 10: Daily Habits Strip, Offline Focus Audio, and Study Mistake Log ----------
  const HABIT_ICONS = ['✨', '🇪🇸', '📚', '💼', '🎓', '💪', '🧠', '💧', '😴', '📝', '🎧', '🏃'];

  function activeHabits() {
    return (Array.isArray(S.set.habits) ? S.set.habits : []).filter(x => x && !x.archived);
  }
  function habitDoneOn(hid, dayStr) {
    return !!(S.set.habitLog && S.set.habitLog[hid] && S.set.habitLog[hid][dayStr]);
  }
  function habitStreak(hid) {
    const log = (S.set.habitLog && S.set.habitLog[hid]) || {};
    let d = log[S.today] ? S.today : addDays(S.today, -1);
    let n = 0;
    while (log[d] && n < 3650) { n++; d = addDays(d, -1); }
    return n;
  }
  async function toggleHabit(hid, dayStr) {
    dayStr = dayStr || S.today;
    S.set.habitLog = S.set.habitLog || {};
    S.set.habitLog[hid] = S.set.habitLog[hid] || {};
    const was = !!S.set.habitLog[hid][dayStr];
    if (was) delete S.set.habitLog[hid][dayStr];
    else S.set.habitLog[hid][dayStr] = true;
    if (await saveSettings()) {
      render();
      const hb = activeHabits().find(x => x.id === hid);
      const allDoneNow = !was && dayStr === S.today && activeHabits().length > 0 && activeHabits().every(x => habitDoneOn(x.id, S.today));
      if (allDoneNow) {
        celebrate();
        toast('All daily habits done today!');
      } else if (!was && hb) {
        const st = habitStreak(hid);
        toast((hb.icon ? hb.icon + ' ' : '') + hb.title + ' done' + (st > 1 ? ' · ' + st + '-day streak!' : '!'));
      }
    }
  }

  function habitsTodayHtml() {
    if (tview().hide.habits) return '';
    const list = activeHabits();
    if (!list.length) {
      return '<div class="card hab-empty"><span class="small muted">' + ic('flame') + ' <b>Daily habits:</b> track tiny 1-tap routines like 15m flashcards or checking job boards.</span><span class="spacer"></span><button class="btn-text" data-act="habits-manage">' + ic('plus') + ' Add habit</button></div>';
    }
    const doneCount = list.filter(x => habitDoneOn(x.id, S.today)).length;
    const days7 = [];
    for (let i = 6; i >= 0; i--) days7.push(addDays(S.today, -i));
    return '<div class="card hab-card">' +
      '<div class="row" style="margin-bottom:8px"><h4 class="spacer" style="margin:0">' + ic('flame') + ' Daily habits <span class="muted small" style="font-weight:500">(' + doneCount + '/' + list.length + ' today)</span></h4>' +
        '<button class="btn-text" data-act="habits-manage">' + ic('sliders') + ' Manage</button></div>' +
      '<div class="hab-grid">' + list.map(hb => {
        const done = habitDoneOn(hb.id, S.today);
        const st = habitStreak(hb.id);
        const col = hb.goalId && projectById(hb.goalId) ? colorOf(hb.goalId) : 'var(--pri)';
        const dots = days7.map(d => '<i class="hab-d' + (habitDoneOn(hb.id, d) ? ' on' : '') + (d === S.today ? ' td' : '') + '" title="' + h(fmtDay(d)) + '"></i>').join('');
        return '<button type="button" class="hab-pill' + (done ? ' on' : '') + '" data-act="habit-toggle" data-id="' + h(hb.id) + '" style="--gc:' + h(col) + '" aria-pressed="' + (done ? 'true' : 'false') + '">' +
          '<span class="hab-ck">' + (done ? ic('check') : '') + '</span>' +
          '<span class="hab-main"><span class="hab-t">' + (hb.icon ? '<span class="g-ic">' + h(hb.icon) + '</span> ' : '') + h(hb.title) + '</span>' +
          '<span class="hab-meta"><span class="hab-dots" aria-hidden="true">' + dots + '</span>' + (st > 0 ? '<span class="hab-st">' + st + 'd</span>' : '') + '</span></span></button>';
      }).join('') + '</div></div>';
  }

  function habitsDialog() {
    const ps = goalProjects().filter(p => !goal(p.id).completed);
    const draw = () => {
      const list = activeHabits();
      const days14 = [];
      for (let i = 13; i >= 0; i--) days14.push(addDays(S.today, -i));
      return (list.length ? list.map(hb => {
        const st = habitStreak(hb.id);
        const gp = hb.goalId ? projectById(hb.goalId) : null;
        return '<div class="hab-m-row"><div class="row"><span class="g-ic">' + h(hb.icon || '✨') + '</span><b class="spacer">' + h(hb.title) + '</b>' +
          (gp ? '<span class="chip-tag">' + h(gp.title) + '</span>' : '') +
          '<span class="small muted">' + st + 'd streak</span>' +
          '<button type="button" class="btn-text ib" data-hb-del="' + h(hb.id) + '" aria-label="Delete habit ' + h(hb.title) + '">' + ic('x') + '</button></div>' +
          '<div class="hab-dots big" title="Last 14 days">' + days14.map(d => '<i class="hab-d' + (habitDoneOn(hb.id, d) ? ' on' : '') + (d === S.today ? ' td' : '') + '" title="' + h(fmtDay(d)) + '"></i>').join('') + '</div></div>';
      }).join('') : '<div class="small muted" style="margin-bottom:10px">No daily habits yet. Add one below (e.g. "15m Spanish flashcards" or "Check job replies").</div>');
    };
    openModal('<h3>' + ic('flame') + ' Daily habits</h3>' +
      '<p class="small muted" style="margin-top:0">Small daily routines stay separate from your task list so Today stays clean.</p>' +
      '<div id="hb-list">' + draw() + '</div>' +
      '<form id="hb-form" class="card" style="margin-top:10px;background:var(--field)">' +
        '<div class="fields"><label class="f">New daily habit<input type="text" id="hb-title" required placeholder="e.g. 15m Anki flashcards" autofocus /></label>' +
        '<label class="f">Icon<select id="hb-icon">' + HABIT_ICONS.map(ic0 => '<option value="' + h(ic0) + '">' + ic0 + '</option>').join('') + '</select></label>' +
        '<label class="f">Link to goal (optional)<select id="hb-goal"><option value="">No specific goal</option>' + ps.map(p => '<option value="' + h(p.id) + '">' + h(p.title) + '</option>').join('') + '</select></label></div>' +
        '<div class="btns" style="margin-top:8px"><button class="btn-primary" type="submit">' + ic('plus') + ' Add habit</button></div></form>' +
      '<div class="btns"><span class="spacer"></span><button class="btn-text" data-x>Done</button></div>', m => {
      const listEl = m.querySelector('#hb-list');
      const bindDel = () => {
        listEl.querySelectorAll('[data-hb-del]').forEach(b => {
          b.onclick = async () => {
            const id = b.dataset.hbDel;
            S.set.habits = (S.set.habits || []).filter(x => x.id !== id);
            if (S.set.habitLog) delete S.set.habitLog[id];
            if (await saveSettings()) { listEl.innerHTML = draw(); bindDel(); render(); toast('Habit removed.'); }
          };
        });
      };
      bindDel();
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('#hb-form').onsubmit = async e => {
        e.preventDefault();
        const title = m.querySelector('#hb-title').value.trim(); if (!title) return;
        const icon = m.querySelector('#hb-icon').value || '✨';
        const goalId = m.querySelector('#hb-goal').value || '';
        S.set.habits = Array.isArray(S.set.habits) ? S.set.habits : [];
        S.set.habits.push({ id: uid(), title: title.slice(0, 60), icon, goalId, archived: false });
        m.querySelector('#hb-title').value = '';
        if (await saveSettings()) { listEl.innerHTML = draw(); bindDel(); render(); toast('Habit added: ' + title); }
      };
    });
  }

  // ---- Built-in Offline Ambient Focus Sound Engine (Web Audio API, zero external URLs) ----
  const FocusAudio = {
    mode: 'off',
    volume: 0.14,
    _ctx: null,
    _nodes: [],
    _gain: null,
    stop() {
      this._nodes.forEach(n => { try { if (n.stop) n.stop(); if (n.disconnect) n.disconnect(); } catch (e) { /* ignore */ } });
      this._nodes = [];
      if (this._ctx) { try { this._ctx.close(); } catch (e) { /* ignore */ } this._ctx = null; }
      this._gain = null;
      this.mode = 'off';
    },
    setVolume(v) {
      this.volume = clamp(+v || 0.14, 0.02, 0.35);
      if (this._gain && this._ctx) {
        try { this._gain.gain.setTargetAtTime(this.volume, this._ctx.currentTime, 0.05); } catch (e) { /* ignore */ }
      }
    },
    start(mode) {
      this.stop();
      if (!mode || mode === 'off') return false;
      this.mode = mode;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return true; // UI state updates cleanly even on headless/unsupported hosts
      try {
        const ctx = new AC();
        this._ctx = ctx;
        const gain = ctx.createGain();
        gain.gain.value = this.volume;
        gain.connect(ctx.destination);
        this._gain = gain;
        if (mode === 'rain' || mode === 'warm') {
          const len = ctx.sampleRate * 2;
          const buf = ctx.createBuffer(1, len, ctx.sampleRate);
          const data = buf.getChannelData(0);
          let last = 0;
          for (let i = 0; i < len; i++) {
            const white = Math.random() * 2 - 1;
            if (mode === 'warm') { last = (last + 0.02 * white) / 1.02; data[i] = last * 3.2; }
            else { last = 0.7 * last + 0.3 * white; data[i] = last * 0.7; }
          }
          const src = ctx.createBufferSource();
          src.buffer = buf; src.loop = true;
          const flt = ctx.createBiquadFilter();
          flt.type = mode === 'rain' ? 'bandpass' : 'lowpass';
          flt.frequency.value = mode === 'rain' ? 950 : 320;
          src.connect(flt); flt.connect(gain); src.start();
          this._nodes.push(src, flt, gain);
        } else if (mode === 'hum') {
          [174, 261.63].forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            osc.type = 'sine'; osc.frequency.value = freq;
            const g2 = ctx.createGain(); g2.gain.value = idx === 0 ? 0.5 : 0.25;
            osc.connect(g2); g2.connect(gain); osc.start();
            this._nodes.push(osc, g2);
          });
          this._nodes.push(gain);
        }
        return true;
      } catch (e) { return true; }
    },
  };

  // ---- Study / Mistake Log ("What tripped me up?") inside each Goal ----
  async function addGoalNote(pid, text, taskTitle) {
    text = String(text || '').trim();
    if (!pid || !text) return false;
    const g = goal(pid);
    g.notes = Array.isArray(g.notes) ? g.notes : [];
    g.notes.unshift({ id: uid(), day: S.today, text: text.slice(0, 300), taskTitle: String(taskTitle || '').trim().slice(0, 100) });
    if (g.notes.length > 100) g.notes = g.notes.slice(0, 100);
    return await saveGoal(pid);
  }

  function goalNotesHtml(pid) {
    const g = goal(pid), list = Array.isArray(g.notes) ? g.notes : [];
    return '<div class="section card gn-card"><h4>' + ic('book') + ' What tripped me up · Study notes' + (list.length ? ' <span class="muted small">(' + list.length + ')</span>' : '') + '</h4>' +
      '<p class="small muted" style="margin:0 0 8px">Jot down mistakes, weak spots, or interview questions you want to review before exam/interview day.</p>' +
      (list.length ? '<div class="gn-list">' + list.slice(0, 20).map(n =>
        '<div class="gn-item"><div class="gn-body"><div>' + h(n.text) + '</div><div class="small muted">' + h(fmtDay(n.day, { month: 'short', day: 'numeric' })) + (n.taskTitle ? ' · ' + h(n.taskTitle) : '') + '</div></div>' +
        '<button type="button" class="btn-text ib" data-act="note-del" data-pid="' + h(pid) + '" data-id="' + h(n.id) + '" aria-label="Delete note">' + ic('x') + '</button></div>'
      ).join('') + '</div>' : '') +
      '<form id="gn-form" class="row" style="margin-top:8px"><input type="text" id="gn-text" class="spacer" placeholder="Add a weak spot or reminder…" aria-label="Study note" required /><button class="btn-primary" type="submit">Save</button></form></div>';
  }
