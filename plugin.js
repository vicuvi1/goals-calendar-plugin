// Host-side entry point: a header button that opens the Goals & Calendar view.
PluginAPI.registerHeaderButton({
  id: 'goals-calendar-open',
  label: 'Goals & Calendar',
  icon: 'flag',
  onClick: function () {
    PluginAPI.showIndexHtmlAsView();
  },
});

// No menu entry here: the app registers one by itself for every iFrame plugin (same label, the plugin's
// icon.svg), and the personal build finds the goals pages through that entry. A second one only logged
// "Duplicate menu entry" on every start.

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
  function addDay(day, n) { var p = day.split('-'); return dayOf(new Date(+p[0], +p[1] - 1, +p[2] + n)); }
  // Days off are kept in the settings as [{ from, to, label }] (dates as YYYY-MM-DD).
  function isDayOff(set, day) {
    var a = (set && Array.isArray(set.daysOff)) ? set.daysOff : [];
    for (var i = 0; i < a.length; i++) { if (a[i] && a[i].from && day >= a[i].from && day <= (a[i].to || a[i].from)) return true; }
    var p = periodOn(set, day), wd = new Date(day + 'T00:00:00').getDay();
    return !!(p && Array.isArray(p.offWd) && p.offWd.indexOf(wd) >= 0);
  }
  // round 6: named periods (exam session, holiday) in the settings: [{ id, from, to, offWd, pause: [projectId] }]; the last one that covers the day wins
  function periodOn(set, day) {
    var a = (set && Array.isArray(set.periods)) ? set.periods : [], best = null;
    for (var i = 0; i < a.length; i++) { if (a[i] && a[i].from && a[i].to && day >= a[i].from && day <= a[i].to) best = a[i]; }
    return best;
  }
  // round 6: a goal paused until a date is back on that date, even before the Goals view has been opened
  function pausedOn(set, g, pid, day) {
    if (g && g.paused && !(g.pausedUntil && g.pausedUntil <= day)) return true;
    var p = periodOn(set, day);
    return !!(p && !p.applied && Array.isArray(p.pause) && p.pause.indexOf(pid) >= 0);
  }
  // The nearest open sub-goal with a date from today to 3 days ahead. goals: { projectId: saved goal data }.
  function nearSubGoal(goals, hiddenGoals, day) {
    var end = addDay(day, 3), best = null;
    Object.keys(goals || {}).forEach(function (pid) {
      var g = goals[pid];
      if (!g || hiddenGoals[pid] || (g.paused && !(g.pausedUntil && g.pausedUntil <= day)) || g.archived || g.completed || !Array.isArray(g.milestones)) return;
      g.milestones.forEach(function (m) { if (m && typeof m.date === 'string' && m.date && !m.done && m.date >= day && m.date <= end && (!best || m.date < best.date)) best = { title: String(m.title || 'Sub-goal'), date: m.date }; });
    });
    if (!best) return null;
    best.days = Math.round((new Date(best.date + 'T00:00:00') - new Date(day + 'T00:00:00')) / 86400000);
    best.text = best.title + (best.days === 0 ? ' is today.' : best.days === 1 ? ' is tomorrow.' : ' in ' + best.days + ' days.');
    return best;
  }

  // The weekly review is due 7 days after the last one, or (round 6) from the chosen weekday on (set.reviewWd, 0 = Sunday)
  // until it is done; a review done up to 2 days before that weekday counts.
  function reviewDue(set, last, day) {
    var wd = set && typeof set.reviewWd === 'number' && set.reviewWd >= 0 && set.reviewWd <= 6 ? set.reviewWd : null;
    if (wd === null) return !last || (new Date(day) - new Date(last)) / 86400000 >= 7;
    var r = day; while (new Date(r + 'T00:00:00').getDay() !== wd) r = addDay(r, -1);
    return !last || last < addDay(r, -2);
  }
  // Exposed for tests: decides what to say at a given moment. Returns a list of { key, title, body }.
  // goals is optional: { projectId: saved goal data }, used for the sub-goal line in the morning.
  function decide(now, set, tasks, hiddenGoals, goals) {
    var out = [], r = set && set.reminders;
    if (!r || !r.on) return out;
    var day = dayOf(now), m = now.getHours() * 60 + now.getMinutes();
    var mine = tasks.filter(function (t) { return !(t.subTaskIds && t.subTaskIds.length) && !hiddenGoals[t.projectId]; });
    var open = mine.filter(function (t) { return !t.isDone; });
    var today = open.filter(function (t) { return t.dueDay === day; });
    var overdue = open.filter(function (t) { return t.dueDay && t.dueDay < day; });
    var mm = toMin(r.morning), em = toMin(r.evening);
    var off = isDayOff(set, day), sub = nearSubGoal(goals, hiddenGoals || {}, day);
    // On a day off the overdue tasks are left alone: the morning only speaks about what was planned for today or a sub-goal that is close.
    if (m >= mm && m < mm + WINDOW_MIN && (today.length || sub || (overdue.length && !off))) {
      var parts = [];
      if (overdue.length && !off) parts.push(plural(overdue.length, 'task') + ' overdue.');
      if (today.length) parts.push('First: ' + today[0].title + (sub ? '.' : ''));
      else if (overdue.length && !off) parts.push('Move one overdue task to today.');
      if (sub) parts.push(sub.text);
      out.push({ key: day + '|morning', title: 'Today: ' + plural(today.length, 'task') + ' planned.', body: parts.join(' ') });
    }
    if (m >= em && m < em + WINDOW_MIN) {
      var worked = mine.some(function (t) { return (t.timeSpentOnDay && t.timeSpentOnDay[day] > 0) || (t.isDone && t.doneOn && dayOf(new Date(t.doneOn)) === day); });
      if (!worked && open.length && !off) out.push({ key: day + '|evening', title: 'Nothing recorded today.', body: 'Fifteen minutes on one task still counts. Open Goals & Calendar and pick one.' });
      else if (today.length) out.push({ key: day + '|evening', title: plural(today.length, 'task') + ' still open today.', body: 'Open Goals & Calendar and press "Close the day": tick what you did and move the rest.' });
      var last = set.lastReviewDay;
      if (mine.length && reviewDue(set, last, day)) out.push({ key: day + '|review', title: 'Time for your weekly review.', body: 'Ten minutes: what got done, what slipped, what changes next week.' });
    }
    return out;
  }
  // While the app's "Reminders when the app is closed" is on for this browser, the server sends them;
  // showing them here too would double every reminder.
  function pushOn() { try { return localStorage.getItem('PERSONAL_PUSH_ON') === '1'; } catch (e) { return false; } }
  async function tick() {
    if (pushOn()) return;
    try {
      var set = await load('settings');
      if (!set) return;
      if (!set.reminders) set.reminders = { on: true, morning: '09:00', evening: '20:00' };
      if (!set.reminders.on) return;
      var tasks = (await PluginAPI.getTasks()) || [];
      var hidden = {}, pids = {}, goals = {};
      tasks.forEach(function (t) { if (t.projectId) pids[t.projectId] = 1; });
      // goals without any task can still have a sub-goal with a date
      try { if (typeof PluginAPI.getAllProjects === 'function') ((await PluginAPI.getAllProjects()) || []).forEach(function (p) { if (p && p.id && !p.isArchived) pids[p.id] = 1; }); } catch (e) { /* tasks are enough */ }
      await Promise.all(Object.keys(pids).map(async function (pid) { var g = await load(goalKey(pid)); if (!g) return; goals[pid] = g; if (pausedOn(set, g, pid, dayOf(new Date())) || g.archived || g.completed) hidden[pid] = 1; }));
      decide(new Date(), set, tasks, hidden, goals).forEach(function (x) { if (!wasFired(x.key)) { markFired(x.key); tell(x.title, x.body); } });
    } catch (e) { /* a reminder must never break the app */ }
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { decide: decide, tick: tick, pushOn: pushOn }; return; }
  setTimeout(tick, 20000);
  setInterval(tick, 60000);
})();
