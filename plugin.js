// Host-side entry points: header button, menu entry, keyboard shortcut, project button, and task context menu actions.
function setNavIntent(intent) {
  try { localStorage.setItem('gc_nav_intent', JSON.stringify(Object.assign({ at: Date.now() }, intent))); } catch (e) { /* ignore */ }
}
PluginAPI.registerHeaderButton({
  id: 'goals-calendar-open',
  label: 'Goals & Calendar',
  icon: 'flag',
  onClick: function () {
    PluginAPI.showIndexHtmlAsView();
  },
});

PluginAPI.registerMenuEntry({
  label: 'Goals & Calendar',
  icon: 'flag',
  onClick: function () {
    PluginAPI.showIndexHtmlAsView();
  },
});

if (typeof PluginAPI.registerShortcut === 'function') {
  try {
    PluginAPI.registerShortcut({
      id: 'goals-calendar-open',
      label: 'Open Goals & Calendar',
      onExec: function () {
        PluginAPI.showIndexHtmlAsView();
      },
    });
  } catch (e) { /* optional on older builds */ }
}

if (typeof PluginAPI.registerWorkContextHeaderButton === 'function') {
  try {
    PluginAPI.registerWorkContextHeaderButton({
      label: 'Goal plan',
      icon: 'flag',
      showFor: ['PROJECT'],
      onClick: function (ctx) {
        if (ctx && ctx.activeId && ctx.activeId !== 'INBOX_PROJECT') {
          setNavIntent({ tab: 'goals', goalId: ctx.activeId });
        }
        PluginAPI.showIndexHtmlAsView();
      },
    });
  } catch (e) { /* optional on older builds */ }
}

if (typeof PluginAPI.registerTaskDetailBlock === 'function') {
  try {
    PluginAPI.registerTaskDetailBlock({ id: 'goal-context', label: 'Goal & milestone' });
  } catch (e) { /* optional on builds before TaskDetailBlock */ }
}

if (typeof PluginAPI.registerTaskContextMenuEntry === 'function') {
  try {
    PluginAPI.registerTaskContextMenuEntry({
      id: 'gc-start-here',
      label: 'Goals: Set as Start here',
      icon: 'play_arrow',
      onClick: async function (ctx) {
        try {
          if (!ctx || !ctx.taskId) return;
          var dc = (typeof PluginAPI.getDayContext === 'function') ? await PluginAPI.getDayContext() : null;
          var d = new Date();
          var todayStr = (dc && dc.todayStr) || (d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
          var raw = await PluginAPI.loadSyncedData('settings');
          var set = raw ? JSON.parse(raw) : {};
          set.firstTask = { day: todayStr, id: ctx.taskId };
          await PluginAPI.persistDataSynced(JSON.stringify(set), 'settings');
          if (typeof PluginAPI.showSnack === 'function') {
            PluginAPI.showSnack({ msg: 'Pinned as "Start here" on Goals & Calendar Today.', type: 'SUCCESS', ico: 'flag' });
          }
        } catch (e) {
          if (typeof PluginAPI.showSnack === 'function') PluginAPI.showSnack({ msg: 'Could not pin task: ' + (e && e.message ? e.message : e), type: 'ERROR' });
        }
      },
    });
    PluginAPI.registerTaskContextMenuEntry({
      id: 'gc-open-goal',
      label: 'Goals: Open goal plan',
      icon: 'flag',
      onClick: async function (ctx) {
        try {
          var tasks = (await PluginAPI.getTasks()) || [];
          var t = ctx && ctx.taskId ? tasks.find(function (x) { return x.id === ctx.taskId; }) : null;
          var pid = t && t.projectId;
          if (!pid && t && t.parentId) {
            var par = tasks.find(function (x) { return x.id === t.parentId; });
            if (par) pid = par.projectId;
          }
          if (pid && pid !== 'INBOX_PROJECT') setNavIntent({ tab: 'goals', goalId: pid });
          PluginAPI.showIndexHtmlAsView();
        } catch (e) {
          PluginAPI.showIndexHtmlAsView();
        }
      },
    });
  } catch (e) { /* optional on older builds */ }
}

// Reminders. They run here (not in the Goals view) so they work while the view is closed.
// Each kind fires at most once per day, inside a 90-minute window after its time.
(function () {
  var WINDOW_MIN = 90;
  var fired = {};
  function pad(n) { return String(n).padStart(2, '0'); }
  function dayOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function toMin(hhmm) { var p = String(hhmm || '').split(':'); return (+p[0] || 0) * 60 + (+p[1] || 0); }
  function load(key) { return PluginAPI.loadSyncedData(key).then(function (r) { return r ? JSON.parse(r) : null; }).catch(function () { return null; }); }
  function goalKey(pid) { return 'goal_' + String(pid).replace(/[^A-Za-z0-9_-]/g, '_'); }
  function wasFired(k) { try { return !!fired[k] || localStorage.getItem('gc_rem_' + k) === '1'; } catch (e) { return !!fired[k]; } }
  function markFired(k) { fired[k] = 1; try { localStorage.setItem('gc_rem_' + k, '1'); } catch (e) { /* ignore */ } }
  function tell(title, body) {
    try { PluginAPI.notify({ title: title, body: body }); } catch (e) { /* ignore */ }
    try { PluginAPI.showSnack({ msg: title + ' ' + body, type: 'INFO', ico: 'flag' }); } catch (e) { /* ignore */ }
  }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  // Exposed for tests: decides what to say at a given moment. Returns a list of { key, title, body }.
  function decide(now, set, tasks, hiddenGoals, dayCtx) {
    var out = [], r = set && set.reminders;
    if (!r || !r.on) return out;
    var diffMs = (dayCtx && typeof dayCtx.startOfNextDayDiffMs === 'number') ? dayCtx.startOfNextDayDiffMs : 0;
    var day = (dayCtx && dayCtx.todayStr) ? dayCtx.todayStr : dayOf(new Date(now.getTime() - diffMs));
    var m = now.getHours() * 60 + now.getMinutes();
    var nonGoals = (set && set.nonGoalIds && typeof set.nonGoalIds === 'object') ? set.nonGoalIds : {};
    var mine = tasks.filter(function (t) {
      return !(t.subTaskIds && t.subTaskIds.length) && !hiddenGoals[t.projectId] && !nonGoals[t.projectId];
    });
    var open = mine.filter(function (t) { return !t.isDone; });
    var today = open.filter(function (t) { return t.dueDay === day; });
    var overdue = open.filter(function (t) { return t.dueDay && t.dueDay < day; });
    var mm = toMin(r.morning), em = toMin(r.evening);
    if (m >= mm && m < mm + WINDOW_MIN && (today.length || overdue.length)) {
      out.push({ key: day + '|morning', title: 'Today: ' + plural(today.length, 'task') + ' planned.',
        body: (overdue.length ? plural(overdue.length, 'task') + ' overdue. ' : '') + (today.length ? 'First: ' + today[0].title : 'Move one overdue task to today.') });
    }
    if (m >= em && m < em + WINDOW_MIN) {
      var worked = mine.some(function (t) {
        return (t.timeSpentOnDay && t.timeSpentOnDay[day] > 0) ||
          (t.isDone && t.doneOn && dayOf(new Date(t.doneOn - diffMs)) === day);
      });
      if (!worked && open.length) out.push({ key: day + '|evening', title: 'Nothing recorded today.', body: 'Fifteen minutes on one task still counts. Open Goals & Calendar and pick one.' });
      else if (today.length) out.push({ key: day + '|evening', title: plural(today.length, 'task') + ' still open today.', body: 'Open Goals & Calendar and press "Close the day": tick what you did and move the rest.' });
      var last = set.lastReviewDay;
      if (mine.length && (!last || (new Date(day) - new Date(last)) / 86400000 >= 7)) out.push({ key: day + '|review', title: 'Time for your weekly review.', body: 'Ten minutes: what got done, what slipped, what changes next week.' });
    }
    return out;
  }
  async function tick() {
    try {
      var set = await load('settings');
      if (!set) return;
      if (!set.reminders) set.reminders = { on: true, morning: '09:00', evening: '20:00' };
      if (!set.reminders.on) return;
      var dayCtx = null;
      if (typeof PluginAPI.getDayContext === 'function') {
        try { dayCtx = await PluginAPI.getDayContext(); } catch (e) { dayCtx = null; }
      }
      var tasks = (await PluginAPI.getTasks()) || [];
      var hidden = {}, pids = {};
      tasks.forEach(function (t) { if (t.projectId) pids[t.projectId] = 1; });
      await Promise.all(Object.keys(pids).map(async function (pid) { var g = await load(goalKey(pid)); if (g && (g.paused || g.archived || g.completed)) hidden[pid] = 1; }));
      decide(new Date(), set, tasks, hidden, dayCtx).forEach(function (x) { if (!wasFired(x.key)) { markFired(x.key); tell(x.title, x.body); } });
    } catch (e) { /* a reminder must never break the app */ }
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { decide: decide }; return; }
  setTimeout(tick, 20000);
  setInterval(tick, 60000);
})();
