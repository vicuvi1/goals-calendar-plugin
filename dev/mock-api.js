// Mock PluginAPI with realistic sample goals for visual previews.
(function () {
  const now = new Date();
  const day = n => { const x = new Date(now); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  let n = 0;
  const T = (title, pid, o) => Object.assign({ id: 't' + (++n), title, timeEstimate: 45 * 60000, timeSpent: 0, isDone: false, projectId: pid, tagIds: [], subTaskIds: [], created: n }, o || {});
  const spent = (h, days) => { const o = {}; days.forEach(d => { o[day(d)] = h * 3600000 / days.length; }); return { timeSpent: h * 3600000, timeSpentOnDay: o }; };
  const tasks = [
    T('Grammar: subjunctive unit 4', 'es', { dueDay: day(0), ...spent(1.5, [-1, 0]) }),
    T('Listening: podcast episode + notes', 'es', { dueDay: day(0), timeEstimate: 30 * 60000 }),
    T('Vocabulary deck: 40 new words', 'es', { dueDay: day(-2) }),
    T('Speaking session with tutor', 'es', { dueDay: day(2), timeEstimate: 60 * 60000 }),
    T('Mock B2 reading paper', 'es', { dueDay: day(5), timeEstimate: 90 * 60000 }),
    T('Write 250-word essay', 'es', {}),
    T('Review irregular preterites', 'es', {}),
    T('Study session', 'es', { isDone: true, doneOn: Date.now() - 86400000, dueDay: day(-1), ...spent(22, [-20, -12, -6, -3, -1]) }),
    T('Update CV', 'job', { isDone: true, doneOn: Date.now() - 3 * 86400000, dueDay: day(-3) }),
    T('Apply: 3 retail roles', 'job', { dueDay: day(0), timeEstimate: 60 * 60000 }),
    T('Follow up on last week\'s applications', 'job', { dueDay: day(1), timeEstimate: 20 * 60000 }),
    T('Prepare interview answers', 'job', { dueDay: day(3) }),
    T('Maths: chapter 5 exercises', 'ex', { dueDay: day(0), timeEstimate: 60 * 60000 }),
    T('Maths: chapter 6 exercises', 'ex', { dueDay: day(1), timeEstimate: 60 * 60000 }),
    T('Physics: past paper 2024', 'ex', { dueDay: day(4), timeEstimate: 120 * 60000 }),
    T('History: summary notes ch. 1-3', 'ex', { isDone: true, doneOn: Date.now() - 2 * 86400000, dueDay: day(-2) }),
    T('History: summary notes ch. 4-6', 'ex', { dueDay: day(6), timeEstimate: 90 * 60000 }),
    T('Physics: formula sheet', 'ex', {}),
  ];
  const projects = [
    { id: 'INBOX_PROJECT', title: 'Inbox', theme: {} },
    { id: 'es', title: 'Reach B2 level in Spanish', theme: { primary: '#e91e63' } },
    { id: 'job', title: 'Get a second job', theme: { primary: '#ff9800' } },
    { id: 'ex', title: 'Pass exams with a 10', theme: { primary: '#3f51b5' } },
  ];
  const ms1 = 'm1', ms2 = 'm2';
  const store = {
    settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 120, weekStart: 1, lastReviewDay: day(-2) }),
    goal_es: JSON.stringify({ deadline: day(120), startDay: day(-30), why: 'So I can work and live in Spain next year.', milestones: [{ id: ms1, title: 'Finish B1 review', date: day(20) }, { id: ms2, title: 'First full mock exam', date: day(60) }], taskMs: {}, measure: { type: 'hours', total: 150, unit: '', weekly: 6 }, log: {}, completed: false, category: 'Study', priority: 1 }),
    goal_job: JSON.stringify({ deadline: day(25), startDay: day(-10), why: 'Extra income before January.', milestones: [], taskMs: {}, measure: { type: 'count', total: 30, unit: 'applications', weekly: 6 }, log: { [day(-6)]: 3, [day(-3)]: 2, [day(-1)]: 2 }, completed: false, category: 'Career', priority: 2 }),
    goal_ex: JSON.stringify({ deadline: day(40), startDay: day(-14), why: '', milestones: [{ id: 'm3', title: 'All chapters summarised', date: day(18) }], taskMs: {}, measure: { type: 'tasks', total: 0, unit: '', weekly: 4 }, log: {}, completed: false, category: 'Study', priority: 1 }),
  };
  window.PluginAPI = {
    getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })),
    getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
    loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { store[k] = s; },
    updateTask: async (id, u) => { Object.assign(tasks.find(t => t.id === id), u); },
    addTask: async o => { const t = T(o.title, o.projectId, { dueDay: o.dueDay, timeEstimate: o.timeEstimate }); if (o.parentId) { const par = tasks.find(x => x.id === o.parentId); if (par) { t.parentId = par.id; par.subTaskIds = (par.subTaskIds || []).concat([t.id]); } } tasks.push(t); return t.id; },
    addProject: async o => { const id = 'p' + projects.length; projects.push({ id, title: o.title, theme: { primary: '#607d8b' } }); return id; },
    updateProject: async (id, u) => { Object.assign(projects.find(p => p.id === id), u); },
    addTaskRepeatCfg: async () => 'rc', startTracking: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
  };
})();
