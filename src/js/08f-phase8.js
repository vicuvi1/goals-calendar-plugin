  // ---------- Phase 8: Appearance Themes, Celebration Burst, Quick + FAB, and Mobile Swipe Gestures ----------
  function applyAppearance() {
    const root = document.documentElement;
    if (IS_STANDALONE) root.dataset.standalone = '1';
    const tm = (S.set && S.set.themeMode) || 'auto';
    if (tm === 'dark') {
      root.dataset.dark = '1';
      root.dataset.themeOverride = 'dark';
    } else if (tm === 'light') {
      root.dataset.dark = '0';
      root.dataset.themeOverride = 'light';
    } else {
      delete root.dataset.themeOverride;
      try {
        const hostDark = getComputedStyle(root).getPropertyValue('--is-dark-theme').trim();
        if (hostDark === '1' || hostDark === '0') root.dataset.dark = hostDark;
        else root.dataset.dark = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? '1' : '0';
      } catch (e) { /* ignore */ }
    }
    if (S.set && S.set.accent && /^#[0-9a-f]{3,6}$/i.test(S.set.accent)) {
      root.style.setProperty('--pri', S.set.accent);
      root.style.setProperty('--pri-ink', textOn(S.set.accent));
    } else {
      root.style.removeProperty('--pri');
      root.style.removeProperty('--pri-ink');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', root.dataset.dark === '1' ? '#15171c' : (S.set && S.set.accent) || '#2196f3');
  }

  function celebrate() {
    const fx = document.getElementById('fx-root');
    if (!fx) return;
    try { if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) { /* ignore */ }
    const pieces = [];
    for (let i = 0; i < 18; i++) {
      const left = 15 + Math.round((i / 18) * 70) + (i % 3) * 2;
      const delay = (i % 6) * 45;
      const col = COLORS[i % COLORS.length];
      pieces.push('<i class="cf-p" style="left:' + left + '%;background:' + col + ';animation-delay:' + delay + 'ms"></i>');
    }
    fx.innerHTML = '<div class="cf-burst" aria-hidden="true">' + pieces.join('') + '</div>';
    setTimeout(() => { if (fx) fx.innerHTML = ''; }, 1500);
  }

  function quickFabDialog() {
    const ps = goalProjects().filter(p => !goal(p.id).completed && !goal(p.id).paused);
    const hrs = ps.filter(p => goal(p.id).measure.type === 'hours');
    const cnts = ps.filter(p => goal(p.id).measure.type === 'count');
    openModal('<h3>' + ic('plus') + ' Quick action</h3>' +
      '<form id="fab-form"><label class="f">Add a task for today<input type="text" id="fab-title" required placeholder="What needs doing?" autofocus /></label>' +
      '<div class="fields"><label class="f">Goal<select id="fab-goal">' + ps.map(p => '<option value="' + h(p.id) + '">' + h((goal(p.id).icon ? goal(p.id).icon + ' ' : '') + p.title) + '</option>').join('') + '<option value="">Inbox</option></select></label>' +
      '<label class="f">Minutes<input type="number" id="fab-min" min="0" step="5" value="30" /></label></div>' +
      '<div class="btns" style="margin-top:8px"><button class="btn-primary" type="submit">Add to Today</button><button type="button" class="btn-text" data-fab-cmd>' + ic('search') + ' Command bar</button></div></form>' +
      (hrs.length || cnts.length ? '<div class="gm-sec"><div class="small muted" style="margin-bottom:6px">Instant log</div><div class="lg-mins">' +
        hrs.map(p => { const qm = goal(p.id).minDay || 15; return '<button type="button" class="btn-text" data-fab-log="' + h(p.id) + '" data-m="' + qm + '">+' + qm + 'm ' + h(p.title) + '</button>'; }).join('') +
        cnts.map(p => '<button type="button" class="btn-text" data-fab-cnt="' + h(p.id) + '">+1 ' + h(unitLabel(goal(p.id))) + ' (' + h(p.title) + ')</button>').join('') +
      '</div></div>' : '') +
      '<div class="btns"><span class="spacer"></span><button class="btn-text" data-x>Close</button></div>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-fab-cmd]').onclick = () => { closeModal(); openCommandBar(); };
      m.querySelector('#fab-form').onsubmit = async e => {
        e.preventDefault();
        const title = m.querySelector('#fab-title').value.trim(); if (!title) return;
        const pid = m.querySelector('#fab-goal').value || null;
        const mins = +m.querySelector('#fab-min').value || 0;
        closeModal();
        if (await createTask({ title, projectId: pid, minutes: mins, dueDay: S.today })) toast('Added "' + title + '" to Today.');
      };
      m.querySelectorAll('[data-fab-log]').forEach(b => { b.onclick = () => { closeModal(); quickLogGoal(b.dataset.fabLog, +b.dataset.m || 15); }; });
      m.querySelectorAll('[data-fab-cnt]').forEach(b => { b.onclick = () => { closeModal(); logCount(b.dataset.fabCnt, 1); toast('+1 logged.'); }; });
    });
  }

  function bindSwipeGestures() {
    let sx = 0, sy = 0, row = null, tid = '';
    view.addEventListener('touchstart', e => {
      if (S.tab !== 'today' || !e.touches || e.touches.length !== 1) return;
      const r = e.target.closest && e.target.closest('.tl-row');
      if (!r || r.classList.contains('done')) return;
      const cb = r.querySelector('input[data-done]');
      if (!cb || cb.disabled) return;
      row = r; tid = cb.dataset.done;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    }, { passive: true });
    view.addEventListener('touchmove', e => {
      if (!row || !e.touches || !e.touches.length) return;
      const dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 12) { row.classList.remove('sw-r', 'sw-l'); row = null; return; }
      row.classList.toggle('sw-r', dx > 45);
      row.classList.toggle('sw-l', dx < -45);
    }, { passive: true });
    view.addEventListener('touchend', async e => {
      if (!row || !tid) return;
      const t = (e.changedTouches && e.changedTouches[0]) || null;
      const r = row, id = tid;
      row.classList.remove('sw-r', 'sw-l');
      row = null; tid = '';
      if (!t) return;
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx)) return;
      if (dx > 70) {
        await setDone(id, true);
        toast('Done!', { label: 'Undo', fn: () => setDone(id, false) });
      } else if (dx < -70) {
        const u = S.unitById[id];
        if (u && !u.timed && !u.arch) {
          const oldDay = u.day;
          if (await scheduleUnit(id, addDays(S.today, 1))) {
            toast('Moved to tomorrow.', { label: 'Undo', fn: () => scheduleUnit(id, oldDay) });
          }
        }
      }
    }, { passive: true });
  }
