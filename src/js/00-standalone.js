  // ---------- Phase 8: Standalone Direct Browser Mode (activates ONLY when opened outside Super Productivity) ----------
  const IS_STANDALONE = !window.PluginAPI;
  if (IS_STANDALONE) {
    const DB_KEY = 'gc_web_db_v1';
    const SYNC_PREFIX = 'gc_web_sync_';
    const pad2 = n => String(n).padStart(2, '0');
    const todayLocal = () => { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
    const loadDb = () => {
      try {
        const raw = localStorage.getItem(DB_KEY);
        const o = raw ? JSON.parse(raw) : null;
        if (o && Array.isArray(o.projects) && Array.isArray(o.tasks)) return o;
      } catch (e) { /* fresh */ }
      return { projects: [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }], tasks: [], archived: [], repeatCfgs: [] };
    };
    const touchUpd = () => { try { localStorage.setItem('gc_web_updated_at', new Date().toISOString()); } catch (e) { /* ignore */ } };
    const saveDb = db => { try { localStorage.setItem(DB_KEY, JSON.stringify(db)); touchUpd(); } catch (e) { /* quota */ } };
    const mkId = p => p + '_' + Math.random().toString(36).slice(2, 9);

    window.PluginAPI = {
      __standalone: true,
      getDayContext: async () => ({ todayStr: todayLocal(), startOfNextDayDiffMs: 0 }),
      getAllProjects: async () => loadDb().projects.map(p => Object.assign({}, p)),
      getTasks: async () => loadDb().tasks.map(t => Object.assign({}, t, { timeSpentOnDay: Object.assign({}, t.timeSpentOnDay || {}) })),
      getArchivedTasks: async () => (loadDb().archived || []).map(t => Object.assign({}, t)),
      getAppState: async () => ({ taskRepeatCfgs: loadDb().repeatCfgs || [] }),
      addProject: async o => {
        const db = loadDb(), id = mkId('proj');
        db.projects.push({ id, title: String((o && o.title) || 'New goal').trim(), theme: Object.assign({}, (o && o.theme) || {}) });
        saveDb(db);
        return id;
      },
      updateProject: async (id, patch) => {
        const db = loadDb(), p = db.projects.find(x => x.id === id);
        if (p && patch) {
          if (patch.title != null) p.title = patch.title;
          if (patch.theme) p.theme = Object.assign({}, p.theme || {}, patch.theme);
          saveDb(db);
        }
      },
      addTask: async o => {
        const db = loadDb(), id = mkId('task');
        db.tasks.push({
          id,
          title: String((o && o.title) || 'Task').trim(),
          projectId: (o && o.projectId) || null,
          parentId: (o && o.parentId) || null,
          subTaskIds: [],
          isDone: !!(o && o.isDone),
          doneOn: o && o.isDone ? Date.now() : null,
          dueDay: (o && o.dueDay) || null,
          dueWithTime: (o && o.dueWithTime) || null,
          timeEstimate: Math.max(0, +(o && o.timeEstimate) || 0),
          timeSpent: Math.max(0, +(o && o.timeSpent) || 0),
          timeSpentOnDay: Object.assign({}, (o && o.timeSpentOnDay) || {}),
          created: Date.now(),
        });
        saveDb(db);
        return id;
      },
      updateTask: async (id, patch) => {
        const db = loadDb(), t = db.tasks.find(x => x.id === id);
        if (t && patch) {
          Object.assign(t, patch);
          if (patch.isDone === true && !t.doneOn) t.doneOn = Date.now();
          if (patch.isDone === false) t.doneOn = null;
          saveDb(db);
        }
      },
      addTaskRepeatCfg: async (taskId, sch) => {
        const db = loadDb(), t = db.tasks.find(x => x.id === taskId), rid = mkId('rep');
        db.repeatCfgs = db.repeatCfgs || [];
        db.repeatCfgs.push(Object.assign({ id: rid, projectId: t ? t.projectId : null, title: t ? t.title : 'Repeating', defaultEstimate: t ? (t.timeEstimate || 0) : 0, isPaused: false }, sch || {}));
        if (t) t.repeatCfgId = rid;
        saveDb(db);
        return rid;
      },
      loadSyncedData: async key => {
        try { return localStorage.getItem(SYNC_PREFIX + key); } catch (e) { return null; }
      },
      persistDataSynced: async (json, key) => {
        try {
          if (!json) localStorage.removeItem(SYNC_PREFIX + key);
          else localStorage.setItem(SYNC_PREFIX + key, String(json));
          touchUpd();
        } catch (e) { /* storage blocked */ }
      },
      listSyncedDataKeys: async prefix => {
        const out = [];
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.indexOf(SYNC_PREFIX) === 0) {
              const name = k.slice(SYNC_PREFIX.length);
              if (!prefix || name.indexOf(prefix) === 0) out.push(name);
            }
          }
        } catch (e) { /* ignore */ }
        return out;
      },
      notify: async o => {
        try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification(o.title || 'Goals & Calendar', { body: o.body || '' }); } catch (e) { /* ignore */ }
      },
      registerHook: () => Promise.resolve(),
      Hooks: {},
    };
  }
