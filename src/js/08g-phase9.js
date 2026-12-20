  // ---------- Phase 9: Installable PWA, Offline Support, Calendar (.ics) Export, and Free Cloud Sync ----------
  const SYNC_CFG_KEY = 'gc_sync_cfg_v1';
  const WEB_UPD_KEY = 'gc_web_updated_at';
  let deferredInstall = null;
  let autoSyncTimer = null;
  let syncBusy = false;

  function initPwa() {
    if (!IS_STANDALONE) return;
    window.addEventListener('beforeinstallprompt', e => {
      try { e.preventDefault(); } catch (err) { /* ignore */ }
      deferredInstall = e;
      if (S.tab === 'settings' && !busy()) render();
    });
    try {
      if (navigator.serviceWorker && /^https?:$/.test(location.protocol)) {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      }
    } catch (e) { /* offline / unsupported */ }
  }

  async function installPwa() {
    if (deferredInstall && typeof deferredInstall.prompt === 'function') {
      try {
        deferredInstall.prompt();
        const choice = await deferredInstall.userChoice;
        deferredInstall = null;
        if (choice && choice.outcome === 'accepted') toast('App installed on your device!');
        if (S.tab === 'settings') render();
        return;
      } catch (e) { /* fall back to instructions */ }
    }
    openModal('<h3>' + ic('download') + ' Install on your phone or PC</h3>' +
      '<p class="small muted">Add Goals &amp; Calendar to your home screen so it opens full-screen like a real app and works even offline:</p>' +
      '<div class="card" style="margin-bottom:10px"><b>iPhone / iPad (Safari)</b><div class="small muted" style="margin-top:4px">Tap the <b>Share</b> button at the bottom → scroll down → tap <b>Add to Home Screen</b>.</div></div>' +
      '<div class="card" style="margin-bottom:10px"><b>Android (Chrome)</b><div class="small muted" style="margin-top:4px">Tap the <b>⋮</b> menu at the top right → tap <b>Install app</b> or <b>Add to Home screen</b>.</div></div>' +
      '<div class="card"><b>Laptop (Chrome / Edge)</b><div class="small muted" style="margin-top:4px">Click the install icon in the right side of the address bar.</div></div>' +
      '<div class="btns"><span class="spacer"></span><button class="btn-primary" data-x>Got it</button></div>', m => {
      m.querySelector('[data-x]').onclick = closeModal;
    });
  }

  // ---- Calendar (.ics) export ----
  function icsEsc(s) {
    return String(s == null ? '' : s)
      .replace(/\\/g, '\\\\')
      .replace(/\r\n|\r|\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }
  function icsDate(ymd) { return String(ymd || '').replace(/-/g, ''); }
  function icsUtc(ms) {
    const d = new Date(ms);
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' +
      pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';
  }
  const ICS_BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

  function buildIcsExport(opts) {
    opts = Object.assign({ deadlines: true, tasks: true, repeats: true, daysAhead: 60 }, opts || {});
    const stamp = icsUtc(Date.now());
    const events = [];
    const pushEvent = (uidStr, summary, desc, startProp, endProp, rrule) => {
      const lines = [
        'BEGIN:VEVENT',
        'UID:' + uidStr + '@goals-calendar',
        'DTSTAMP:' + stamp,
        startProp,
        endProp,
        'SUMMARY:' + icsEsc(summary),
      ];
      if (desc) lines.push('DESCRIPTION:' + icsEsc(desc));
      if (rrule) lines.push('RRULE:' + rrule);
      lines.push('END:VEVENT');
      events.push(lines.join('\r\n'));
    };

    const minDay = addDays(S.today, -7);
    const maxDay = addDays(S.today, Math.max(7, +opts.daysAhead || 60));

    if (opts.deadlines) {
      goalProjects().forEach(p => {
        const g = goal(p.id);
        if (g.completed || g.paused) return;
        const prefix = (g.icon ? g.icon + ' ' : '');
        if (g.deadline && validDay(g.deadline) && g.deadline >= minDay) {
          pushEvent('dl-' + p.id, prefix + 'Deadline: ' + p.title, g.why || 'Goal deadline',
            'DTSTART;VALUE=DATE:' + icsDate(g.deadline),
            'DTEND;VALUE=DATE:' + icsDate(addDays(g.deadline, 1)));
        }
        (g.milestones || []).forEach(m => {
          if (!m.done && m.date && validDay(m.date) && m.date >= minDay) {
            pushEvent('ms-' + p.id + '-' + m.id, prefix + 'Milestone: ' + m.title + ' (' + p.title + ')',
              'Checkpoint for ' + p.title,
              'DTSTART;VALUE=DATE:' + icsDate(m.date),
              'DTEND;VALUE=DATE:' + icsDate(addDays(m.date, 1)));
          }
        });
      });
    }

    if (opts.tasks) {
      S.units.filter(u => u.open && !u.arch && u.day && u.day >= S.today && u.day <= maxDay).forEach(u => {
        const p = u.pid ? projectById(u.pid) : null;
        const g = u.pid ? goal(u.pid) : null;
        const title = (p ? p.title + ': ' : '') + u.t.title;
        const durMin = Math.max(15, Math.round(u.min || S.set.defaultEstMin || 30));
        const desc = (p ? 'Goal: ' + p.title + '\n' : '') + 'Estimated: ' + fmtMin(durMin) + (g && g.why ? '\nWhy: ' + g.why : '');
        if (u.t.dueWithTime) {
          pushEvent('task-' + u.id, title, desc,
            'DTSTART:' + icsUtc(u.t.dueWithTime),
            'DTEND:' + icsUtc(u.t.dueWithTime + durMin * 60000));
        } else {
          pushEvent('task-' + u.id, title + ' (' + fmtMin(durMin) + ')', desc,
            'DTSTART;VALUE=DATE:' + icsDate(u.day),
            'DTEND;VALUE=DATE:' + icsDate(addDays(u.day, 1)));
        }
      });
    }

    if (opts.repeats) {
      (S.repeatCfgs || []).forEach(c => {
        if (!c || c.isPaused) return;
        if (c.projectId && (isNonGoal(c.projectId) || (S.goals[c.projectId] && (S.goals[c.projectId].paused || S.goals[c.projectId].archived || S.goals[c.projectId].completed)))) return;
        const p = c.projectId ? projectById(c.projectId) : null;
        const startDay = c.startDate && validDay(c.startDate) && c.startDate >= S.today ? c.startDate : S.today;
        let rrule = '';
        if (c.repeatCycle === 'DAILY') rrule = 'FREQ=DAILY;INTERVAL=' + Math.max(1, +c.repeatEvery || 1);
        else if (c.repeatCycle === 'WEEKLY') {
          const days = WD.map((k, i) => c[k] ? ICS_BYDAY[i] : '').filter(Boolean);
          rrule = 'FREQ=WEEKLY;INTERVAL=' + Math.max(1, +c.repeatEvery || 1) + (days.length ? ';BYDAY=' + days.join(',') : '');
        } else if (c.repeatCycle === 'MONTHLY') rrule = 'FREQ=MONTHLY;INTERVAL=' + Math.max(1, +c.repeatEvery || 1);
        if (!rrule) return;
        const durMin = Math.max(15, Math.round((c.defaultEstimate || 0) / 60000) || 60);
        const title = (p ? p.title + ': ' : '') + (c.title || 'Repeating block');
        if (c.startTime && /^\d{1,2}:\d{2}$/.test(c.startTime)) {
          const sp = c.startTime.split(':'), dt = parseDay(startDay);
          dt.setHours(+sp[0], +sp[1], 0, 0);
          pushEvent('rep-' + c.id, title, 'Repeating goal study block (' + fmtMin(durMin) + ')',
            'DTSTART:' + icsUtc(dt.getTime()),
            'DTEND:' + icsUtc(dt.getTime() + durMin * 60000),
            rrule);
        } else {
          pushEvent('rep-' + c.id, title + ' (' + fmtMin(durMin) + ')', 'Repeating goal block',
            'DTSTART;VALUE=DATE:' + icsDate(startDay),
            'DTEND;VALUE=DATE:' + icsDate(addDays(startDay, 1)),
            rrule);
        }
      });
    }

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Goals & Calendar//v' + VERSION + '//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Goals & Calendar',
    ].concat(events, ['END:VCALENDAR']).join('\r\n') + '\r\n';
    return { ics, count: events.length };
  }

  function downloadMime(filename, text, mime) {
    try {
      const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename; a.style.display = 'none';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 5000);
      return true;
    } catch (e) { return false; }
  }

  function icsExportDialog() {
    openModal('<h3>' + ic('calendar') + ' Export to Google / Apple Calendar</h3>' +
      '<p class="small muted" style="margin-top:0">Creates a standard <code>.ics</code> calendar file you can import into Google Calendar, Apple Calendar, or Outlook so your deadlines and study blocks trigger native phone alarms.</p>' +
      '<div class="fields" style="grid-template-columns:1fr;gap:6px;margin-bottom:10px">' +
        '<label class="ck"><input type="checkbox" id="ics-dl" checked /> Goal deadlines &amp; upcoming milestones</label>' +
        '<label class="ck"><input type="checkbox" id="ics-tk" checked /> Scheduled tasks (next 60 days)</label>' +
        '<label class="ck"><input type="checkbox" id="ics-rp" checked /> Repeating study blocks</label>' +
      '</div>' +
      '<div id="ics-sum" class="small muted" style="margin-bottom:10px"></div>' +
      '<div class="btns"><button class="btn-primary" data-ics-dl>' + ic('download') + ' Download .ics file</button><button class="btn-text" data-ics-cp>Copy .ics text</button><span class="spacer"></span><button class="btn-text" data-x>Close</button></div>', m => {
      const getOpts = () => ({
        deadlines: m.querySelector('#ics-dl').checked,
        tasks: m.querySelector('#ics-tk').checked,
        repeats: m.querySelector('#ics-rp').checked,
      });
      const sum = m.querySelector('#ics-sum');
      const refresh = () => {
        const res = buildIcsExport(getOpts());
        sum.innerHTML = 'Ready to export <b>' + res.count + '</b> calendar event' + (res.count === 1 ? '' : 's') + '.';
        return res;
      };
      refresh();
      m.querySelectorAll('input[type=checkbox]').forEach(cb => { cb.onchange = refresh; });
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('[data-ics-dl]').onclick = () => {
        const res = refresh();
        if (!res.count) { toast('Nothing matched your selected checkboxes.'); return; }
        const ok = downloadMime('goals-calendar-' + S.today + '.ics', res.ics, 'text/calendar;charset=utf-8');
        toast(ok ? 'Downloaded goals-calendar-' + S.today + '.ics (' + res.count + ' events).' : 'Could not auto-download — use Copy .ics text instead.');
      };
      m.querySelector('[data-ics-cp]').onclick = async () => {
        const res = refresh();
        const ok = await copyText(res.ics);
        toast(ok ? 'Copied .ics calendar text (' + res.count + ' events).' : 'Could not copy.');
      };
    });
  }

  // ---- Free Private Cloud Sync (GitHub Gist — local-only token, never synced in goal payloads) ----
  function loadSyncCfg() {
    try {
      const o = JSON.parse(localStorage.getItem(SYNC_CFG_KEY) || '{}');
      return {
        token: typeof o.token === 'string' ? o.token.trim() : '',
        gistId: typeof o.gistId === 'string' ? o.gistId.trim() : '',
        autoSync: o.autoSync !== false,
        lastSyncAt: typeof o.lastSyncAt === 'string' ? o.lastSyncAt : '',
        lastDir: typeof o.lastDir === 'string' ? o.lastDir : '',
      };
    } catch (e) { return { token: '', gistId: '', autoSync: true, lastSyncAt: '', lastDir: '' }; }
  }
  function saveSyncCfg(cfg) {
    try { localStorage.setItem(SYNC_CFG_KEY, JSON.stringify(cfg)); } catch (e) { /* storage blocked */ }
  }
  function encodePairCode(token, gistId) {
    const json = JSON.stringify({ t: String(token || '').trim(), g: String(gistId || '').trim() });
    return 'GC1:' + btoa(unescape(encodeURIComponent(json)));
  }
  function decodePairCode(raw) {
    let s = String(raw || '').trim();
    if (!s) throw new Error('Paste a Pair Code first.');
    if (s.indexOf('GC1:') === 0) s = decodeURIComponent(escape(atob(s.slice(4).trim())));
    let o;
    try { o = JSON.parse(s); } catch (e) { throw new Error('That Pair Code does not look valid.'); }
    const token = String((o && (o.t || o.token)) || '').trim();
    const gistId = String((o && (o.g || o.gistId)) || '').trim();
    if (!token || !gistId) throw new Error('Pair Code is missing the sync key or vault ID.');
    return { token, gistId };
  }

  async function applyCloudPayload(o) {
    const parsed = parseBackup(JSON.stringify(o));
    if (parsed.hasWebDb) {
      try { localStorage.setItem('gc_web_db_v1', JSON.stringify(parsed.raw.standaloneDb)); } catch (e) { /* ignore */ }
      S.goals = {}; S.broken = {};
      await loadActive(); await loadArchive();
    }
    if (parsed.hasSettings) {
      S.set = Object.assign({}, DEF_SET, parsed.settings);
      if (!S.set.reviewNotes || typeof S.set.reviewNotes !== 'object') S.set.reviewNotes = {};
      S.set.reminders = Object.assign({ on: true, morning: '09:00', evening: '20:00' }, S.set.reminders || {});
      S.set.todayView = Object.assign({ sort: 'priority', compact: false, hide: {} }, S.set.todayView || {});
      await saveSettings({ skipAutoSync: true });
    }
    let n = 0;
    for (const item of parsed.mapped) {
      S.goals[item.pid] = item.goal;
      delete S.broken[item.pid];
      if (await saveGoal(item.pid, { skipAutoSync: true })) n++;
    }
    try { localStorage.setItem(WEB_UPD_KEY, o.exportedAt || new Date().toISOString()); } catch (e) { /* ignore */ }
    buildIndex(); S.sig = signature(); render();
    return n;
  }

  async function pushCloudSync() {
    const cfg = loadSyncCfg();
    if (!cfg.token) throw new Error('Add a free GitHub personal token (gist scope) first.');
    if (typeof fetch !== 'function') throw new Error('Network fetch is unavailable here.');
    const payload = buildBackupPayload();
    const body = {
      description: 'Goals & Calendar Private Sync',
      files: { 'goals-calendar-sync.json': { content: JSON.stringify(payload) } },
    };
    const isNew = !cfg.gistId;
    if (isNew) body.public = false;
    const url = isNew ? 'https://api.github.com/gists' : 'https://api.github.com/gists/' + encodeURIComponent(cfg.gistId);
    const res = await fetch(url, {
      method: isNew ? 'POST' : 'PATCH',
      headers: {
        'Accept': 'application/vnd.github+json',
        'Authorization': 'Bearer ' + cfg.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('Cloud sync failed (HTTP ' + res.status + '). Check your token has "gist" permission.');
    const data = await res.json();
    if (data && data.id) cfg.gistId = data.id;
    cfg.lastSyncAt = payload.exportedAt;
    cfg.lastDir = 'push';
    saveSyncCfg(cfg);
    try { localStorage.setItem(WEB_UPD_KEY, payload.exportedAt); } catch (e) { /* ignore */ }
    return { gistId: cfg.gistId, syncedAt: cfg.lastSyncAt, created: isNew };
  }

  async function pullCloudSync(opts) {
    opts = opts || {};
    const cfg = loadSyncCfg();
    if (!cfg.token || !cfg.gistId) throw new Error('Connect or paste a Pair Code first.');
    if (typeof fetch !== 'function') throw new Error('Network fetch is unavailable here.');
    const res = await fetch('https://api.github.com/gists/' + encodeURIComponent(cfg.gistId), {
      headers: {
        'Accept': 'application/vnd.github+json',
        'Authorization': 'Bearer ' + cfg.token,
      },
    });
    if (!res.ok) throw new Error('Could not read cloud vault (HTTP ' + res.status + ').');
    const data = await res.json();
    const file = data && data.files && data.files['goals-calendar-sync.json'];
    if (!file || !file.content) throw new Error('No Goals & Calendar sync data found in this vault yet.');
    const remote = JSON.parse(file.content);
    const localAt = (() => { try { return localStorage.getItem(WEB_UPD_KEY) || ''; } catch (e) { return ''; } })();
    const remTs = Date.parse(remote.exportedAt || '') || 0;
    const locTs = Date.parse(localAt) || 0;
    if (!opts.force && locTs > remTs + 5000) {
      return { status: 'local_newer', remote, localAt };
    }
    syncBusy = true;
    try {
      const goalsCount = await applyCloudPayload(remote);
      cfg.lastSyncAt = new Date().toISOString();
      cfg.lastDir = 'pull';
      saveSyncCfg(cfg);
      return { status: 'pulled', remote, goalsCount };
    } finally { syncBusy = false; }
  }

  function scheduleAutoSync() {
    if (syncBusy) return;
    const cfg = loadSyncCfg();
    if (!cfg.token || !cfg.gistId || !cfg.autoSync) return;
    clearTimeout(autoSyncTimer);
    autoSyncTimer = setTimeout(() => { pushCloudSync().catch(() => {}); }, 3500);
  }

  function cloudSyncDialog() {
    const cfg = loadSyncCfg();
    const pair = (cfg.token && cfg.gistId) ? encodePairCode(cfg.token, cfg.gistId) : '';
    openModal('<h3>' + ic('cloud') + ' Phone &harr; PC Cloud Sync</h3>' +
      '<p class="small muted" style="margin-top:0">Syncs your goals, tasks, habits, and settings through your own <b>free private GitHub Gist</b>. Your key stays only on your devices — no third-party servers.</p>' +
      (pair ? '<div class="fc yes" style="margin-bottom:10px"><div class="fc-h">' + ic('check') + ' Connected to your private vault</div>' +
        '<div class="small">Vault ID: <code>' + h(cfg.gistId) + '</code>' + (cfg.lastSyncAt ? ' · Last synced ' + h(new Date(cfg.lastSyncAt).toLocaleString()) : '') + '</div>' +
        '<div class="btns" style="margin-top:8px"><button class="btn-primary" data-cs-push>' + ic('upload') + ' Push to cloud</button><button class="btn-text" data-cs-pull>' + ic('download') + ' Pull from cloud</button><button class="btn-text" data-cs-copy>Copy Pair Code for phone</button></div></div>' : '') +
      '<div id="cs-status" class="small" role="status" style="min-height:18px;margin-bottom:8px"></div>' +
      '<details' + (!pair ? ' open' : '') + ' class="card" style="margin-bottom:10px"><summary><b>Option A — Pair a second device (2 seconds)</b></summary>' +
        '<p class="small muted" style="margin:6px 0">Already set up on your laptop or phone? Paste the Pair Code here:</p>' +
        '<div class="row"><input type="text" id="cs-pair" class="spacer" placeholder="Paste GC1:… Pair Code" /><button type="button" class="btn-primary" data-cs-apply-pair>Connect &amp; Pull</button></div></details>' +
      '<details' + (!pair ? ' open' : '') + ' class="card"><summary><b>Option B — Set up new private cloud vault (free)</b></summary>' +
        '<p class="small muted" style="margin:6px 0">Create a free GitHub personal token with only the <code>gist</code> checkbox ticked, paste it below, and leave Vault ID empty to create a brand-new private vault automatically.</p>' +
        '<div class="fields"><label class="f">GitHub token (gist scope)<input type="password" id="cs-tok" value="' + h(cfg.token) + '" placeholder="ghp_…" /></label>' +
        '<label class="f">Vault Gist ID (auto-filled on first push)<input type="text" id="cs-gid" value="' + h(cfg.gistId) + '" placeholder="Leave blank for new vault" /></label></div>' +
        '<label class="ck" style="margin-top:8px"><input type="checkbox" id="cs-auto"' + (cfg.autoSync ? ' checked' : '') + ' /> Auto-push changes quietly in the background</label>' +
        '<div class="btns"><button type="button" class="btn-primary" data-cs-save>' + ic('cloud') + ' Save &amp; Push now</button>' + (pair ? '<button type="button" class="btn-text" data-cs-disconnect>Disconnect</button>' : '') + '</div></details>' +
      '<div class="btns"><span class="spacer"></span><button class="btn-text" data-x>Close</button></div>', m => {
      const st = m.querySelector('#cs-status');
      const setSt = (msg, isErr) => { st.className = 'small ' + (isErr ? 'danger' : 'muted'); st.textContent = msg; };
      m.querySelector('[data-x]').onclick = closeModal;
      const pushBtn = m.querySelector('[data-cs-push]');
      if (pushBtn) pushBtn.onclick = async () => {
        setSt('Uploading to your private vault…');
        try {
          await pushCloudSync();
          setSt('Synced to cloud!');
          toast('Synced to cloud.');
          if (S.tab === 'settings') render();
        } catch (e) { setSt(errMsg(e), true); }
      };
      const pullBtn = m.querySelector('[data-cs-pull]');
      if (pullBtn) pullBtn.onclick = async () => {
        setSt('Checking cloud vault…');
        try {
          const r = await pullCloudSync();
          if (r.status === 'local_newer') {
            const ok = await confirmBox('This device looks newer', 'Your current device has newer local changes than the cloud vault. Overwrite this device with the cloud copy anyway?');
            if (!ok) { cloudSyncDialog(); return; }
            await pullCloudSync({ force: true });
            toast('Pulled cloud copy.');
          } else {
            toast('Synced from cloud (' + r.goalsCount + ' goals).');
            closeModal();
          }
        } catch (e) { setSt(errMsg(e), true); }
      };
      const copyBtn = m.querySelector('[data-cs-copy]');
      if (copyBtn) copyBtn.onclick = async () => {
        const cur = loadSyncCfg();
        const code = encodePairCode(cur.token, cur.gistId);
        const ok = await copyText(code);
        setSt(ok ? 'Pair Code copied! Paste it into Option A on your phone or laptop.' : 'Pair Code: ' + code);
      };
      m.querySelector('[data-cs-apply-pair]').onclick = async () => {
        try {
          const d = decodePairCode(m.querySelector('#cs-pair').value);
          saveSyncCfg({ token: d.token, gistId: d.gistId, autoSync: true, lastSyncAt: '', lastDir: '' });
          setSt('Paired! Pulling your data from the cloud…');
          const r = await pullCloudSync({ force: true });
          toast('Device paired and synced (' + r.goalsCount + ' goals)!');
          closeModal();
        } catch (e) { setSt(errMsg(e), true); }
      };
      m.querySelector('[data-cs-save]').onclick = async () => {
        const tok = m.querySelector('#cs-tok').value.trim();
        const gid = m.querySelector('#cs-gid').value.trim();
        const auto = m.querySelector('#cs-auto').checked;
        if (!tok) { setSt('Paste your GitHub token first.', true); return; }
        saveSyncCfg({ token: tok, gistId: gid, autoSync: auto, lastSyncAt: cfg.lastSyncAt, lastDir: cfg.lastDir });
        setSt('Connecting and syncing…');
        try {
          const r = await pushCloudSync();
          toast(r.created ? 'Private cloud vault created and synced!' : 'Synced to cloud!');
          closeModal();
          if (S.tab === 'settings') render();
        } catch (e) { setSt(errMsg(e), true); }
      };
      const disc = m.querySelector('[data-cs-disconnect]');
      if (disc) disc.onclick = () => {
        try { localStorage.removeItem(SYNC_CFG_KEY); } catch (e) { /* ignore */ }
        toast('Cloud sync disconnected on this device (your cloud vault was not deleted).');
        closeModal();
        if (S.tab === 'settings') render();
      };
    });
  }
