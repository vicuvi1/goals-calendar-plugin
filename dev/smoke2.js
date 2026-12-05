const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]);
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
let tasks = [T('a', 'Overdue <b>x</b>', { dueDay: day(-2) }), T('b', 'Today big', { dueDay: day(0), timeEstimate: 200 * 60000, timeSpent: 30 * 60000, timeSpentOnDay: { [day(0)]: 30 * 60000 } }), T('c', 'Backlog one'), T('c2', 'Backlog two', { timeEstimate: 0 }),
  T('par', 'Parent', { dueDay: day(1), subTaskIds: ['s1', 's2'] }), T('s1', 'Sub one', { parentId: 'par', projectId: null }), T('s2', 'Sub two', { parentId: 'par', projectId: null, isDone: true, doneOn: Date.now() }),
  T('rep', 'Daily rep', { repeatCfgId: 'r1', dueDay: day(0) }), T('e', 'P2 task', { projectId: 'p2', dueDay: day(3) }), T('tm', 'Timed', { dueWithTime: Date.now() + 3600e3 })];
let projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Learn Spanish', theme: { primary: '#ffeb3b' } }, { id: 'p2', title: 'Run 10k', theme: { primary: '#3f51b5' } }];
let store = {}, calls = [], failLoad = false;
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [T('z', 'Archived', { isDone: true, dueDay: day(-5), doneOn: Date.now() - 5 * 864e5 })],
  getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => { if (failLoad) throw new Error('bridge timeout'); return store[k] || null; }, persistDataSynced: async (s, k) => { calls.push(['persist', k]); store[k] = s; },
  updateTask: async (id, u) => { calls.push(['update', id, u]); Object.assign(tasks.find(t => t.id === id), u); },
  addTask: async o => { calls.push(['add', o.title, o.dueDay, o.timeEstimate]); const id = 'n' + tasks.length; tasks.push(T(id, o.title, { projectId: o.projectId, dueDay: o.dueDay, timeEstimate: o.timeEstimate })); return id; },
  addProject: async o => { const id = 'p' + projects.length; projects.push({ id, title: o.title, theme: { primary: '#000', accent: 'x' } }); return id; }, updateProject: async (id, u) => { calls.push(['updProj', id, u]); Object.assign(projects.find(p => p.id === id), u); },
  addTaskRepeatCfg: async (id, s) => { calls.push(['repeat', id, s]); return 'rc'; }, startTracking: async id => { calls.push(['track', id]); }, notify: async c => { calls.push(['notify', c.title]); }, registerHook: () => Promise.resolve(), Hooks: {},
};
async function run() {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; } });
  const w = dom.window, doc = w.document; const wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const txt = s => (doc.querySelector(s) || { textContent: '<none>' }).textContent.replace(/\s+/g, ' ');
  const ev = (el, t) => el.dispatchEvent(new w.Event(t, { bubbles: true, cancelable: true }));
  const click = s => { const el = typeof s === 'string' ? doc.querySelector(s) : s; if (!el) throw new Error('missing ' + s); el.click(); };
  await wait(300);
  console.log('TODAY:', txt('#view').slice(0, 460));
  console.log('xss safe', ![...doc.querySelectorAll('#view b')].some(b => b.textContent === 'x'));
  click('[data-tab=goals]'); await wait(30); console.log('GOALS:', [...doc.querySelectorAll('.goal-card')].map(c => c.textContent.replace(/\s+/g, ' ').slice(0, 190)));
  click('[data-act=new-goal]'); await wait(60); doc.getElementById('ng-title').value = 'Get second job'; const ty = doc.getElementById('ng-type'); ty.value = 'count'; ev(ty, 'change'); doc.getElementById('ng-unit').value = 'applications'; doc.getElementById('ng-total').value = '30'; doc.getElementById('ng-weekly').value = '5'; doc.getElementById('ng-deadline').value = day(30); ev(doc.getElementById('ng'), 'submit'); await wait(150);
  console.log('NEW GOAL saved:', store['goal_p3']);
  click('#g-summary [data-act=log]'); await wait(60); click('#g-summary [data-act=log]'); await wait(60); console.log('count summary:', txt('#g-summary').slice(0, 260));
  click('[data-act=back]'); await wait(30); click('.goal-card[data-id=p1]'); await wait(30);
  console.log('DETAIL rows', doc.querySelectorAll('.task').length, '| sub rows', doc.querySelectorAll('.task.sub').length, '| parent cb disabled', doc.querySelector('input[data-done=par]').disabled);
  const dl = doc.getElementById('g-deadline'); dl.value = '0002-01-01'; ev(dl, 'change'); await wait(40); console.log('bad year ignored:', !store['goal_p1'] || !/0002/.test(store['goal_p1']));
  dl.value = day(10); ev(dl, 'change'); await wait(60);
  const gt = doc.getElementById('g-type'); gt.value = 'hours'; ev(gt, 'change'); await wait(60); const tot = doc.getElementById('g-total'); tot.value = '10'; ev(tot, 'change'); await wait(60);
  console.log('p1 goal:', store['goal_p1']); console.log('p1 summary:', txt('#g-summary').slice(0, 300));
  doc.getElementById('ms-new-title').value = 'M1'; doc.getElementById('ms-new-date').value = day(4); ev(doc.getElementById('ms-add'), 'submit'); await wait(60);
  click('#g-summary [data-act=plan-goal]'); await wait(60); console.log('PLAN:', txt('.plan-list')); click('.modal [data-ok]'); await wait(200);
  console.log('toast:', txt('.toast')); click('.toast button'); await wait(200); console.log('after undo c day:', tasks.find(t => t.id === 'c').dueDay);
  click('[data-act=bulk]'); await wait(60); doc.getElementById('bk').value = '- Vocab 45m\n2. Mock exam 2h\nPlain'; doc.getElementById('bk-plan').checked = false; click('.modal [data-ok]'); await wait(250);
  click('[data-act=repeat]'); await wait(60); doc.getElementById('rp-title').value = 'Study'; ev(doc.getElementById('rp'), 'submit'); await wait(200);
  click('[data-tab=calendar]'); await wait(40); console.log('CAL days', doc.querySelectorAll('.day').length, 'over', doc.querySelectorAll('.day.over').length, 'chips', doc.querySelectorAll('.grid .chip').length, 'markers', [...doc.querySelectorAll('.marker')].map(m => m.textContent), 'side', doc.querySelectorAll('.sidebar .chip').length, 'timed draggable', doc.querySelector('.chip[data-id=tm]')?.getAttribute('draggable'), 'arch', doc.querySelector('.chip[data-id=z]')?.getAttribute('draggable'));
  click('.grid .chip[data-id=par]'); await wait(40); console.log('move dlg:', txt('.modal').slice(0, 170)); click('.modal [data-mv="' + day(7) + '"]'); await wait(120);
  click('.grid .chip[data-id=z]'); await wait(40); console.log('arch dlg locked:', /archived/.test(txt('.modal'))); doc.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(30); console.log('esc closed', !doc.querySelector('.modal'));
  click('[data-act=mode][data-mode=week]'); await wait(30); console.log('week days', doc.querySelectorAll('.day').length);
  click('.day[data-day="' + day(0) + '"] .dh'); await wait(40); console.log('day dlg:', txt('.modal h3')); doc.getElementById('ad-title').value = 'From cal'; ev(doc.getElementById('ad-form'), 'submit'); await wait(200);
  click('[data-tab=today]'); await wait(40); click('[data-act=all-today]'); await wait(250); console.log('a moved to today:', tasks.find(t => t.id === 'a').dueDay === day(0));
  click('[data-act=track]'); await wait(30);
  click('[data-tab=review]'); await wait(40); console.log('REVIEW:', txt('#view').slice(0, 360)); click('[data-act=rv-done]'); await wait(60);
  click('[data-tab=settings]'); await wait(30); doc.getElementById('set-wlimit').value = '0'; click('[data-act=save-settings]'); await wait(60); console.log('settings', store.settings);
  click('[data-tab=goals]'); await wait(30); if (doc.querySelector('[data-act=back]')) { click('[data-act=back]'); await wait(30); }
  click('[data-act=ai-goal]'); await wait(60); console.log('AI prompt ok:', /goal coach/.test(doc.getElementById('ai-prompt').value), doc.getElementById('ai-prompt').value.length);
  const ain = doc.getElementById('ai-in'); ain.value = 'nonsense'; click('.modal [data-check]'); await wait(30); console.log('AI bad:', txt('#ai-prev'));
  ain.value = 'Here is your plan:\n```json\n' + JSON.stringify({ title: 'B2 <i>Spanish</i>', why: 'Live in Spain', deadline: day(100), measure: { type: 'hours', total: 120, unit: '', weekly: 8 }, milestones: [{ title: 'B1 done', date: day(30) }, { title: 'Mock', date: 'soon' }], tasks: [{ title: 'Unit 1', minutes: 45, day: day(1), milestone: 'b1 done' }, { title: 'Unit 2', minutes: 60, day: '', milestone: '' }, { title: 'Old', minutes: 30, day: day(-3), milestone: 'Mock' }] }) + '\n```\nGood luck!'; ev(ain, 'input');
  click('.modal [data-check]'); await wait(30); console.log('AI preview:', txt('#ai-prev')); click('.modal [data-check]'); await wait(400);
  console.log('AI goal saved:', store['goal_p4']); console.log('AI detail:', txt('#g-summary').slice(0, 200), '| rows', doc.querySelectorAll('.task').length, '| html safe', ![...doc.querySelectorAll('#view i')].some(x => x.textContent === 'Spanish'));
  click('[data-tab=year]'); await wait(60); console.log('YEAR:', 'bars', doc.querySelectorAll('.rm-bar').length, 'ms', doc.querySelectorAll('.rm-ms').length, 'today line', !!doc.querySelector('.rm-today'), 'cells', doc.querySelectorAll('.hm-c').length, 'lit', doc.querySelectorAll('.hm-c.l1,.hm-c.l2,.hm-c.l3,.hm-c.l4').length, 'mp rows', doc.querySelectorAll('.mp-row').length);
  const mp = doc.querySelector('[data-mp]'); mp.value = '12'; ev(mp, 'change'); await wait(80); console.log('YEAR plan saved:', /monthPlan":\{"\d{4}-\d{2}":12/.test(store['goal_' + mp.dataset.mp])); click('[data-act=yr-next]'); await wait(40); console.log('YEAR next:', txt('.cal-head h3'), 'today line', !!doc.querySelector('.rm-today'));
  click('[data-tab=guide]'); await wait(40); console.log('GUIDE:', 'steps', doc.querySelectorAll('.g-step').length, '| title', txt('.guide h1')); click('.g-step [data-act=go-tab][data-t=review]'); await wait(40); console.log('GUIDE jump to review:', doc.querySelector('.tab.active').dataset.tab);
  click('[data-tab=review]'); await wait(40); const rn = doc.querySelector('[data-rn=bad]'); rn.value = 'Too tired after work'; ev(rn, 'change'); await wait(80); console.log('NOTES saved:', /Too tired after work/.test(store.settings), '| next-week button', !!doc.querySelector('[data-act=plan-overdue-next]') || 'no overdue now');
  click('[data-tab=goals]'); await wait(40); const cardsBefore = doc.querySelectorAll('.goal-card').length; click('.goal-card'); await wait(40); const apid = doc.querySelector('[data-act=archive-goal]').dataset.id; click('[data-act=archive-goal]'); await wait(120); console.log('ARCHIVE:', 'cards', cardsBefore, '->', doc.querySelectorAll('.goal-card').length, '| stored', /"archived":true/.test(store['goal_' + apid]), '| list', txt('details.arch summary')); click('[data-tab=today]'); await wait(40); const hiddenToday = !doc.querySelector('#view').textContent.includes(projects.find(p => p.id === apid).title); click('[data-tab=goals]'); await wait(40); click('[data-act=unarchive-goal]'); await wait(120); console.log('ARCHIVE hidden on Today:', hiddenToday, '| back after Bring back:', doc.querySelectorAll('.goal-card').length === cardsBefore);
  click('[data-tab=settings]'); await wait(40); doc.getElementById('set-rem-m').value = '07:30'; click('[data-act=save-settings]'); await wait(60); console.log('REMINDER settings:', JSON.stringify(JSON.parse(store.settings).reminders));
  tasks.push(T('cd1', 'Close me', { dueDay: day(0) }), T('cd2', 'Move me', { dueDay: day(0) }), T('cd3', 'Tomorrow first', { dueDay: day(1) })); click('[data-tab=today]'); await wait(60);
  console.log('RECOVER options:', JSON.stringify(w.__gcTest.recoverOptions('p1')));
  await w.__gcTest.reload(); await wait(60); click('[data-act=close-day]'); await wait(60); console.log('CLOSE DAY rows:', doc.querySelectorAll('.cd-row').length, '| first options', doc.querySelectorAll('#cd-first option').length); doc.querySelector('[data-cd-done=cd1]').checked = true; doc.querySelector('[data-cd-mv=cd2]').value = day(7); doc.getElementById('cd-first').value = 'cd3'; click('.modal [data-ok]'); await wait(400);
  console.log('CLOSE DAY result:', 'cd1 done', tasks.find(x => x.id === 'cd1').isDone, '| cd2 moved to next week', tasks.find(x => x.id === 'cd2').dueDay === day(7), '| first task saved', JSON.parse(store.settings).firstTask.id, '| closed today', JSON.parse(store.settings).lastCloseDay === day(0), '| badge', !!doc.querySelector('.hero-close .badge'));
  console.log('CALLS', JSON.stringify(calls.filter(c => c[0] !== 'persist'))); console.log('ERRORS', errs);
  failLoad = true; const before = JSON.stringify(store);
  const dom2 = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, beforeParse(w2) { w2.PluginAPI = api; w2.scrollTo = () => {}; } }); await wait(300);
  console.log('FAIL-LOAD view:', dom2.window.document.querySelector('#view').textContent.replace(/\s+/g, ' ').slice(0, 130), '| store untouched', before === JSON.stringify(store));
  process.exit(0);
}
run().catch(e => { console.error('TEST FAIL', e); process.exit(1); });
