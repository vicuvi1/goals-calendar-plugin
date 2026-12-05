// Round 19: plan sub-goals by dragging them onto the timeline ("No date yet" tray, suggestions, drag off, card handles,
// "Spread them for me", a pasted list in "New sub-goal", List view's "No date yet").
// usage: node timeline-tray-test.js <index.html>
const { JSDOM } = require('jsdom'); const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const d = new Date(); const day = n => { const x = new Date(d); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
const T = (id, title, o = {}) => Object.assign({ id, title, timeEstimate: 60 * 60000, timeSpent: 0, isDone: false, projectId: 'p1', tagIds: [], subTaskIds: [], created: 1 }, o);
const tasks = [T('a', 'Lista de clienți', { dueDay: day(1) }), T('b', 'Mesaje către 10 clienți', { dueDay: day(2) })];
const projects = [{ id: 'INBOX_PROJECT', title: 'Inbox', theme: {} }, { id: 'p1', title: 'Get 10000 $ from my Business', theme: {} }, { id: 'p2', title: 'Exams', theme: {} },
  { id: 'p3', title: 'No deadline', theme: {} }, { id: 'p4', title: 'Empty', theme: {} }, { id: 'p5', title: 'Ongoing', theme: {} }, { id: 'p6', title: 'All dated', theme: {} }, { id: 'pc', title: 'Done goal', theme: {} }];
const M = (id, title, n, o) => Object.assign({ id, title, date: n == null ? '' : day(n) }, o || {});
const store = {
  // day 14 and day 28 are days off; the buffer weekday is today's weekday (day 42 is one)
  settings: JSON.stringify({ dailyLimitMin: 180, weekendLimitMin: 180, weekStart: 1, daysOff: [{ from: day(14), to: day(14), label: 'x' }, { from: day(28), to: day(28), label: 'y' }], ap: { buf: new Date(day(42) + 'T12:00').getDay() } }),
  goal_p1: JSON.stringify({ deadline: day(60), startDay: day(-5), measure: { type: 'tasks', total: 0 }, taskMs: { a: 'u1', b: 'u1' },
    milestones: [M('d1', 'Website live', 10), M('u1', 'Find First Paying client'), M('u2', 'Ofertă de vânzări', null, { hours: 4 }), M('d2', 'Cursul de vânzări', 30), M('u3', 'Portofoliu')] }),
  goal_p2: JSON.stringify({ deadline: day(53), startDay: day(-4), measure: { type: 'tasks', total: 0 },
    milestones: [M('e1', 'E1', 1), M('e2', 'E2', 2), M('e3', 'E3', 3), M('e4', 'E4', 3), M('e5', 'E5', 9), M('e6', 'E6', 17), M('e7', 'E7', 45), M('x1', 'Extra')] }),
  goal_p3: JSON.stringify({ measure: { type: 'tasks', total: 0 }, milestones: [M('n1', 'Unu'), M('n2', 'Doi'), M('n3', 'Trei')] }),
  goal_p4: JSON.stringify({ measure: { type: 'tasks', total: 0 }, milestones: [] }),
  goal_p5: JSON.stringify({ ongoing: true, startDay: day(-10), measure: { type: 'hours', total: 0, weekly: 3 }, milestones: [M('o1', 'Ongoing A', 5), M('o2', 'Ongoing B')] }),
  goal_p6: JSON.stringify({ deadline: day(40), startDay: day(-2), measure: { type: 'tasks', total: 0 }, milestones: [M('f1', 'F1', 8), M('f2', 'F2', 20)] }),
  goal_pc: JSON.stringify({ deadline: day(20), completed: true, completedOn: day(-1), measure: { type: 'tasks', total: 0 }, milestones: [M('c1', 'C1'), M('c2', 'C2', 5)] }),
};
let writes = 0;
const api = {
  getTasks: async () => tasks.map(t => ({ ...t })), getArchivedTasks: async () => [], getAllProjects: async () => projects.map(p => ({ ...p })), getDayContext: async () => ({ todayStr: day(0), startOfNextDayDiffMs: 0 }),
  loadSyncedData: async k => store[k] || null, persistDataSynced: async (s, k) => { writes++; store[k] = s; },
  updateTask: async (id, u) => { Object.assign(tasks.find(t => t.id === id), u); }, addTask: async () => 'x', addProject: async () => 'np', updateProject: async () => {},
  startTracking: async () => {}, registerHook: () => Promise.resolve(), Hooks: {},
};
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.PluginAPI = api; w.scrollTo = () => {}; w.scrollBy = () => {}; } });
  const w = dom.window, doc = w.document, wait = ms => new Promise(r => setTimeout(r, ms)); const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const q = s => doc.querySelector(s), qa = s => [...doc.querySelectorAll(s)], txt = s => { const e = typeof s === 'string' ? q(s) : s; return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
  const key = (el, k, o = {}) => el.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o)));
  const ptr = (el, type, x, y, o = {}) => { const e = new w.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }); if (o.pt) Object.defineProperty(e, 'pointerType', { value: o.pt }); el.dispatchEvent(e); };
  const G = id => JSON.parse(store['goal_' + id]), ms = (pid, id) => G(pid).milestones.find(m => m.id === id);
  const R18 = () => w.__gcTest.r18, R19 = () => w.__gcTest.r19;
  let fail = 0; const ok = (name, c, extra) => { if (!c) fail++; console.log((c ? 'ok   ' : 'FAIL ') + name + (extra && !c ? '  ' + extra : '')); };
  await wait(300);
  const openGoal = async id => { q('[data-tab=goals]').click(); await wait(40); q('[data-act=open-goal][data-id=' + id + ']').click(); await wait(80); };
  const rect = (el, r) => { if (el) el.getBoundingClientRect = () => Object.assign({ width: r.right - r.left, height: r.bottom - r.top }, r); };
  // the line at y 100..200, 1000 px wide; the tray at y 0..40 (they are redrawn after each save, so mock again)
  const mock = () => { rect(q('.mt-in'), { left: 0, right: 1000, top: 100, bottom: 200 }); rect(q('.r19-tray'), { left: 0, right: 1000, top: 0, bottom: 40 }); };
  const xOf = n => R18().pos(R18().boxR(q('.mt-box')), day(n)) / 100 * 1000;
  const undo = async () => { q('.toast button').click(); await wait(120); };

  // ---------- 1. the tray ----------
  await openGoal('p1');
  const chips = qa('.mt-box .r19-tray .r19-chip');
  ok('1 tray inside the timeline card, above the line', !!q('.mt-box > .r19-tray') && q('.mt-box > .r19-tray').compareDocumentPosition(q('.mt-box > .mt')) === 4);
  ok('1 one chip per sub-goal without a date, in their order', chips.map(c => c.dataset.id).join(',') === 'u1,u2,u3', chips.map(c => c.dataset.id).join(','));
  ok('1 a chip: name + hours target or task count', /Find First Paying client/.test(txt(chips[0])) && txt(chips[0].querySelector('.r19-cm')) === '2 tasks' && txt(chips[1].querySelector('.r19-cm')) === '4 h' && !chips[2].querySelector('.r19-cm'));
  ok('1 the dated ones are not in the tray', !q('.r19-chip[data-id=d1]'));

  // drag a chip onto the line (plain scale)
  mock(); ok('drop: plain scale here', !q('.mt-box').dataset.k);
  let w0 = writes, x = xOf(15);
  ptr(q('.r19-chip[data-id=u1]'), 'pointerdown', 20, 20);
  ptr(doc.body, 'pointermove', x + 1, 150);
  ok('1 while dragging: the dashed diamond on the line and the tip with the date and the need per week', !!q('.mt-in .r19-gh') && !q('.mt-tip').hidden && /a week/.test(txt('.mt-tip')) && !!q('.r19-fly'), txt('.mt-tip'));
  const tip15 = txt('.mt-tip');
  ptr(doc.body, 'pointerup', x + 1, 150); await wait(150);
  ok('1 drop: the sub-goal gets the day under the pointer (plain scale)', ms('p1', 'u1').date === day(15), ms('p1', 'u1').date);
  ok('1 the tip named that day', tip15.indexOf(new w.Intl.DateTimeFormat('en-US', { month: 'short' }).format(new Date(day(15) + 'T12:00'))) >= 0, tip15);
  ok('1 one save, Undo offered, nothing left behind', writes - w0 === 1 && /Undo/.test(txt('.toast')) && !q('.r19-fly') && !q('.r19-gh'), writes - w0);
  ok('1 the chip left the tray, a diamond is on the line', !q('.r19-chip[data-id=u1]') && !!q('.mt-m[data-id=u1]'));
  await undo();
  ok('1 Undo: back in the tray with no date', ms('p1', 'u1').date === '' && !!q('.r19-chip[data-id=u1]'));
  // a click (no move) opens the sub-goal card
  await wait(400);
  q('.r19-chip[data-id=u2]').click(); await wait(40);
  ok('1 a click on a chip opens its sub-goal card', !!q('.pop .r7-card[data-id=u2]'));
  key(doc.activeElement, 'Escape'); await wait(30);
  // dropped off the line: nothing changes
  mock(); w0 = writes;
  ptr(q('.r19-chip[data-id=u2]'), 'pointerdown', 20, 20); ptr(doc.body, 'pointermove', 500, 600); ptr(doc.body, 'pointerup', 500, 600); await wait(80);
  ok('1 dropped away from the line: nothing saved', writes === w0 && ms('p1', 'u2').date === '');

  // touch: long-press then drag; a quick swipe is a scroll
  mock(); w0 = writes;
  ptr(q('.r19-chip[data-id=u3]'), 'pointerdown', 20, 20, { pt: 'touch' }); ptr(doc.body, 'pointermove', 40, 60, { pt: 'touch' }); await wait(400);
  ok('1 touch: moving before the long-press does not drag', !q('.r19-fly') && !w.__gcTest.r19.state.drag);
  ptr(q('.r19-chip[data-id=u3]'), 'pointerdown', 20, 20, { pt: 'touch' }); await wait(400);
  ok('1 touch: a long-press picks it up', !!q('.r19-fly'));
  ptr(doc.body, 'pointermove', xOf(20), 150, { pt: 'touch' }); ptr(doc.body, 'pointerup', xOf(20), 150, { pt: 'touch' }); await wait(150);
  ok('1 touch: dropped on the line', ms('p1', 'u3').date === day(20) && writes - w0 === 1, ms('p1', 'u3').date);
  await undo();

  // keyboard placing
  mock(); w0 = writes;
  let chip = q('.r19-chip[data-id=u1]'); chip.focus(); key(chip, 'Enter');
  ok('1 keyboard: Enter starts placing (ghost on the line at today)', !!q('.r19-gh') && chip.classList.contains('r19-placing') && Math.abs(parseFloat(q('.r19-gh').style.left) - R18().pos(R18().boxR(q('.mt-box')), day(0))) < 0.01);
  key(chip, 'ArrowRight'); key(chip, 'ArrowRight'); key(chip, 'ArrowRight', { shiftKey: true }); key(chip, 'ArrowLeft');
  ok('1 keyboard: ←/→ a day, Shift a week (the ghost follows, the live text says it)', Math.abs(parseFloat(q('.r19-gh').style.left) - R18().pos(R18().boxR(q('.mt-box')), day(8))) < 0.01 && /a week|\d/.test(txt('#r19-live')), txt('#r19-live'));
  ok('1 keyboard: nothing saved while placing', writes === w0);
  key(chip, 'Enter'); await wait(150);
  ok('1 keyboard: Enter places it (one save)', ms('p1', 'u1').date === day(8) && writes - w0 === 1, ms('p1', 'u1').date);
  await undo();
  chip = q('.r19-chip[data-id=u1]'); chip.focus(); w0 = writes;
  key(chip, 'Enter'); key(chip, 'ArrowLeft', { shiftKey: true }); key(chip, 'ArrowLeft', { shiftKey: true });
  ok('1 keyboard: it stops at the start of the line', Math.abs(parseFloat(q('.r19-gh').style.left) - R18().pos(R18().boxR(q('.mt-box')), day(-5))) < 0.01);
  key(chip, 'Escape'); await wait(60);
  ok('1 keyboard: Escape cancels (no save, no ghost)', writes === w0 && !q('.r19-gh') && !chip.classList.contains('r19-placing') && ms('p1', 'u1').date === '');

  // ---------- 5. spread (pure) ----------
  const S1 = R19().spread('p1');
  ok('5 spread: even between today and the deadline, in their order, skipping a day another sub-goal has (day 30)', S1.list.map(x => x.id + '@' + x.day).join(',') === ['u1@' + day(15), 'u2@' + day(31), 'u3@' + day(45)].join(','), JSON.stringify(S1.list.map(x => x.day)));
  const S3 = R19().spread('p3');
  ok('5 spread: days off (14, 28) and the buffer weekday (day 42) are skipped', S3.list.map(x => x.day).join(',') === [day(15), day(29), day(43)].join(','), JSON.stringify(S3.list.map(x => x.day)));
  ok('5 spread: no deadline → over the next 8 weeks, and it says so', S3.to === day(56) && /no deadline/.test(S3.note) && /8 weeks/.test(S3.note));
  // the preview, Apply, one Undo
  mock(); w0 = writes;
  q('.r19-tray [data-act=r19-spread]').click(); await wait(40);
  ok('5 spread: a preview first ("A → Dec 12 …"), nothing saved yet', !!q('.pop .r19-spl') && q('.pop').querySelectorAll('.r19-spl li').length === 3 && /→/.test(txt('.pop .r19-spl')) && writes === w0, txt('.pop'));
  ok('5 spread: Apply has the focus', doc.activeElement && doc.activeElement.dataset.x === 'apply');
  q('.pop [data-x=cancel]').click(); await wait(30);
  ok('5 spread: Cancel saves nothing', !q('.pop') && writes === w0 && ms('p1', 'u1').date === '');
  q('.r19-tray [data-act=r19-spread]').click(); await wait(40); q('.pop [data-x=apply]').click(); await wait(150);
  ok('5 spread: Apply dates all three in one save', ms('p1', 'u1').date === day(15) && ms('p1', 'u2').date === day(31) && ms('p1', 'u3').date === day(45) && writes - w0 === 1);
  ok('5 spread: no tray once all have a date (only the hidden drop zone)', !q('.r19-chip') && !!q('.r19-tray.r19-none[hidden]'));
  await undo();
  ok('5 spread: one Undo takes all three back', ['u1', 'u2', 'u3'].every(id => ms('p1', id).date === '') && qa('.r19-chip').length === 3);

  // ---------- 2. suggestions in "Add on the line" ----------
  q('[data-act=r7-add]').click(); await wait(40);
  let inp = q('.pop .r7-names [data-k=t]');
  ok('2 empty name: the undated ones are offered as quick picks', !!q('.pop .r19-qp:not([hidden])') && q('.pop').querySelectorAll('.r19-qp .r19-qc').length === 3);
  inp.value = 'VANZARI'; inp.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(20);
  let os = qa('.pop .r19-o');
  ok('2 typing lists matching sub-goals, accents ignored: undated first ("No date"), then dated ("→ move here")', os.length === 2 && os[0].dataset.id === 'u2' && /No date/.test(txt(os[0])) && os[1].dataset.id === 'd2' && /move here/.test(txt(os[1])), os.map(o => txt(o)).join(' | '));
  ok('2 typing hides the quick picks', !!q('.pop .r19-qp[hidden]'));
  key(inp, 'ArrowDown'); key(inp, 'ArrowDown');
  ok('2 arrow keys move through the list', os[1].getAttribute('aria-selected') === 'true' && inp.getAttribute('aria-activedescendant') === os[1].id);
  key(inp, 'Enter'); await wait(20);
  const dIn = q('.pop [data-k=d]'); dIn.value = day(25); dIn.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(10);
  let pk = q('.pop .r19-pk');
  ok('2 a pick turns the row into a chip "Name · Dec 9 → <date>"', !!pk && /Cursul de vânzări/.test(txt(pk)) && /→/.test(txt(pk)) && !q('.pop .r19-sug'), txt(pk));
  pk.querySelector('[data-r19x]').click(); await wait(10);
  ok('2 × undoes the pick (the typed text comes back)', !q('.pop .r19-pk') && q('.pop .r7-names [data-k=t]').value === 'VANZARI' && !q('.pop .r7-names [data-k=t]').hidden);
  inp = q('.pop .r7-names [data-k=t]'); inp.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(10);
  q('.pop .r19-o[data-id=d2]').click(); await wait(10);
  ok('2 a click picks too', !!q('.pop .r19-pk') && /Cursul/.test(txt('.pop .r19-pk')));
  q('.pop .r7-name [data-x=add]').click(); await wait(10);
  const rows = qa('.pop .r7-name'), inp2 = rows[rows.length - 1].querySelector('[data-k=t]');
  inp2.value = 'Primul contract'; inp2.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(20);
  ok('2 the button counts picks and new names', /Add 2 sub-goals/.test(txt('.pop [data-x=sub]')) && q('.pop [data-x=note]').disabled, txt('.pop [data-x=sub]'));
  ok('2 a name that matches nothing shows no list', !q('.pop .r19-sug'));
  w0 = writes; const n0 = G('p1').milestones.length;
  q('.pop [data-x=sub]').click(); await wait(150);
  const nw = G('p1').milestones.find(m => m.title === 'Primul contract');
  ok('2 Add: the picked (dated) one is moved, the new one created, in ONE save', ms('p1', 'd2').date === day(25) && !!nw && nw.date === day(25) && G('p1').milestones.length === n0 + 1 && writes - w0 === 1, JSON.stringify(G('p1').milestones.map(m => m.id + ':' + m.date)));
  await undo();
  ok('2 one Undo takes both back', ms('p1', 'd2').date === day(30) && !G('p1').milestones.some(m => m.title === 'Primul contract'));
  // quick pick
  mock(); q('[data-act=r7-add]').click(); await wait(40);
  q('.pop .r19-qp .r19-qc[data-id=u3]').click(); await wait(10);
  w0 = writes; q('.pop [data-x=sub]').click(); await wait(150);
  ok('2 quick pick + Add: it gets the box date (today here)', ms('p1', 'u3').date === day(0) && writes - w0 === 1 && G('p1').milestones.length === n0, ms('p1', 'u3').date);
  await undo();
  // the line click path still adds new ones the old way
  q('[data-act=r7-add]').click(); await wait(40);
  inp = q('.pop .r7-names [data-k=t]'); inp.value = 'Brand nou'; inp.dispatchEvent(new w.Event('input', { bubbles: true })); q('.pop [data-x=sub]').click(); await wait(150);
  ok('2 without a pick the box works as before', G('p1').milestones.some(m => m.title === 'Brand nou' && m.date === day(0)));
  await undo();

  // ---------- 3. drag a diamond into the tray ----------
  mock(); w0 = writes;
  const xd = xOf(10), dm = q('.mt-m[data-id=d1]');
  ptr(dm, 'pointerdown', xd, 150); ptr(dm, 'pointermove', xd, 120);
  ok('3 while a diamond is dragged the tray is a drop target ("Drop here to remove the date")', q('.mt-box').classList.contains('r19-dz') && /Drop here to remove the date/.test(txt('.r19-tray .r19-dzt')));
  ptr(dm, 'pointermove', xd + 40, 20);
  ok('3 over the tray: highlighted, the tip says it, the diamond stays at its date', q('.mt-box').classList.contains('r19-over') && /Remove the date/.test(txt('.mt-tip')) && Math.abs(parseFloat(dm.style.left) - xd / 10) < 0.01);
  ptr(dm, 'pointerup', xd + 40, 20); await wait(150);
  ok('3 dropped: the date is removed (not deleted), one save', ms('p1', 'd1') && ms('p1', 'd1').date === '' && writes - w0 === 1 && !!q('.r19-chip[data-id=d1]'));
  ok('3 no stray card opened by the drop', !q('.pop .r7-card'));
  await undo();
  ok('3 one Undo puts the date back', ms('p1', 'd1').date === day(10));
  // dragged back onto the line instead: a normal date move
  mock(); const dm2 = q('.mt-m[data-id=d1]');
  ptr(dm2, 'pointerdown', xd, 150); ptr(dm2, 'pointermove', xd, 20); ptr(dm2, 'pointermove', xOf(12), 150);
  ok('3 back over the line: the tray is not highlighted', !q('.mt-box').classList.contains('r19-over'));
  ptr(dm2, 'pointerup', xOf(12), 150); await wait(150);
  ok('3 ...and the drop moves the date as before', ms('p1', 'd1').date === day(12) && !q('.mt-box').classList.contains('r19-dz'));
  await undo();
  // an empty tray is still a target (over the header)
  await openGoal('p6');
  ok('3 all dated: no chips, a hidden drop zone', !q('.r19-chip') && !!q('.r19-tray.r19-none[hidden]'));
  rect(q('.mt-in'), { left: 0, right: 1000, top: 100, bottom: 200 }); rect(q('.r19-tray'), { left: 10, right: 990, top: 6, bottom: 44 });
  const f1x = R18().pos(R18().boxR(q('.mt-box')), day(8)) / 100 * 1000, fm = q('.mt-m[data-id=f1]'); w0 = writes;
  ptr(fm, 'pointerdown', f1x, 150); ptr(fm, 'pointermove', f1x, 20);
  ok('3 empty tray: shown as a drop target while dragging', q('.mt-box').classList.contains('r19-dz') && q('.mt-box').classList.contains('r19-over'));
  ptr(fm, 'pointerup', f1x, 20); await wait(150);
  ok('3 empty tray: drop removes the date; the tray now has the chip', ms('p6', 'f1').date === '' && !!q('.r19-chip[data-id=f1]') && writes - w0 === 1);
  await undo();

  // ---------- non-linear scale (round 18) + a group's list ----------
  await openGoal('p2');
  ok('scale: the dense goal uses the non-linear scale and still has the tray', !!q('.mt-box').dataset.k && !!q('.r19-chip[data-id=x1]'));
  mock(); w0 = writes;
  let bad = '';
  for (const n of [-4, 0, 1, 5, 9, 16, 17, 30, 53]) { const got = R18().dayAt(q('.mt-box'), xOf(n)); if (got !== day(n)) { bad = n + ' → ' + got; break; } }
  ok('scale: the drop maps every position back to its day (inverse of the scale)', !bad, bad);
  ptr(q('.r19-chip[data-id=x1]'), 'pointerdown', 20, 20); ptr(doc.body, 'pointermove', xOf(16) + 1, 150); ptr(doc.body, 'pointerup', xOf(16) + 1, 150); await wait(150);
  ok('scale: a chip dropped in the non-linear scale gets the day under the pointer', ms('p2', 'x1').date === day(16), ms('p2', 'x1').date);
  await undo();
  mock();
  q('.r18-gm[data-ids="e3,e4"]').click(); await wait(40);
  const gn = q('.pop .r18-gn[data-id=e4]'); w0 = writes;
  ok('3 a group marker list is open', !!gn);
  ptr(gn, 'pointerdown', 400, 300); ptr(doc.body, 'pointermove', 420, 20);
  ok('3 dragging a row of a group list closes the list and shows the drop target', !q('.pop') && q('.mt-box').classList.contains('r19-over'));
  ptr(doc.body, 'pointerup', 420, 20); await wait(150);
  ok('3 a row of a group list dropped in the tray loses its date', ms('p2', 'e4').date === '' && writes - w0 === 1);
  await undo();

  // ---------- 4. sub-goal cards: a handle ----------
  await openGoal('p1');
  ok('4 open sub-goal cards have a handle', !!q('.sg-sec .sg[data-sg=u1] .r19-hd') && !!q('.sg-sec .sg[data-sg=d1] .r19-hd'));
  mock(); w0 = writes;
  ptr(q('.sg[data-sg=u2] .r19-hd'), 'pointerdown', 300, 700); ptr(doc.body, 'pointermove', xOf(33), 150);
  ok('4 dragging a card shows the same tip', /a week/.test(txt('.mt-tip')) && !!q('.r19-gh'), txt('.mt-tip'));
  ptr(doc.body, 'pointerup', xOf(33), 150); await wait(150);
  ok('4 a card dropped on the line gets that day', ms('p1', 'u2').date === day(33) && writes - w0 === 1);
  await undo();
  mock(); w0 = writes;
  ptr(q('.sg[data-sg=d2] .r19-hd'), 'pointerdown', 300, 700); ptr(doc.body, 'pointermove', 300, 20); ptr(doc.body, 'pointerup', 300, 20); await wait(150);
  ok('4 a dated card dropped on the tray loses its date', ms('p1', 'd2').date === '' && writes - w0 === 1);
  await undo();
  const hd = q('.sg[data-sg=u3] .r19-hd'); hd.focus(); key(hd, 'Enter'); key(hd, 'ArrowRight'); key(hd, 'Enter'); await wait(150);
  ok('4 the handle works with the keyboard too', ms('p1', 'u3').date === day(1));
  await undo();

  // ---------- 6. a pasted list in "New sub-goal" ----------
  const ti = q('#ms-new-title'), pe = new w.Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(pe, 'clipboardData', { value: { getData: () => '- Find clients\r\n2. Send offers\n• Close first deal\n\n' } });
  ti.dispatchEvent(pe); await wait(20);
  ok('6 pasting several lines: a list of them, bullets and numbers cleaned', pe.defaultPrevented && qa('.r19-many [data-r19m]').map(i => i.value).join('|') === 'Find clients|Send offers|Close first deal', qa('.r19-many [data-r19m]').map(i => i.value).join('|'));
  ok('6 the button says "Add 3 sub-goals"; the name field is no longer required', /Add 3 sub-goals/.test(txt('[data-act=r19-madd]')) && !q('#ms-new-title').required);
  q('.r19-many [data-act=r19-mrm][data-i="1"]').click(); await wait(10);
  const e0 = q('.r19-many [data-r19m="0"]'); e0.value = 'Find 5 clients'; e0.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok('6 a row can be removed or edited', qa('.r19-many [data-r19m]').length === 2 && /Add 2 sub-goals/.test(txt('[data-act=r19-madd]')));
  w0 = writes; const n1 = G('p1').milestones.length;
  q('[data-act=r19-madd]').click(); await wait(150);
  const added = G('p1').milestones.slice(n1);
  ok('6 "Add N sub-goals": all of them in one save, with no date', added.map(m => m.title + ':' + m.date).join('|') === 'Find 5 clients:|Close first deal:' && writes - w0 === 1, JSON.stringify(added));
  ok('6 they land in the tray', !!qa('.r19-chip').find(c => /Find 5 clients/.test(txt(c))) && !q('.r19-many') && q('#ms-new-title').required);
  await undo();
  ok('6 one Undo removes them all', G('p1').milestones.length === n1);
  const pe2 = new w.Event('paste', { bubbles: true, cancelable: true }); Object.defineProperty(pe2, 'clipboardData', { value: { getData: () => '1) Alpha\n2) Beta' } });
  q('#ms-new-title').dispatchEvent(pe2); await wait(10);
  q('#ms-new-date').value = day(40); q('#ms-new-title').value = 'Gamma'; w0 = writes;
  q('#ms-add').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(150);
  ok('6 with the date field set (and a typed name), Enter adds them all on that date', ['Alpha', 'Beta', 'Gamma'].every(t => G('p1').milestones.some(m => m.title === t && m.date === day(40))) && writes - w0 === 1);
  await undo();
  const pe3 = new w.Event('paste', { bubbles: true, cancelable: true }); Object.defineProperty(pe3, 'clipboardData', { value: { getData: () => 'just one line' } });
  q('#ms-new-title').dispatchEvent(pe3);
  ok('6 one pasted line is a normal paste', !pe3.defaultPrevented && !q('.r19-many'));
  ok('6 lines helper cleans bullets, numbers and checkboxes', R19().lines('* a\n- [ ] b\n10. c\n  d  ').join('|') === 'a|b|c|d');

  // ---------- List view (round 18) ----------
  await openGoal('p2');
  q('[data-act=r18-view][data-v=list]').click(); await wait(60);
  ok('list: a "No date yet" group with a date field per row and the Spread button', qa('.r18-lh').some(e => txt(e) === 'No date yet') && !!q('.r19-nl .r19-dp[data-r19date=x1]') && !!q('.r18-list [data-act=r19-spread]') && !q('.r19-tray'));
  ok('list: the undated one is not under Later', !qa('.r18-ls:not(.r19-nl) [data-id=x1]').length);
  const dp = q('.r19-dp[data-r19date=x1]'); dp.value = day(6); w0 = writes; dp.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(150);
  ok('list: picking a date saves it (one save) and the row moves to its week', ms('p2', 'x1').date === day(6) && writes - w0 === 1 && !q('.r19-dp'));
  await undo();
  q('.r18-list [data-act=r19-spread]').click(); await wait(40);
  ok('list: Spread opens the preview', !!q('.pop .r19-spl'));
  key(doc.activeElement, 'Escape'); await wait(30);
  q('[data-act=r18-view][data-v=line]').click(); await wait(60);

  // ---------- goals without a deadline, without sub-goals, ongoing, completed ----------
  await openGoal('p3');
  ok('no deadline and no dated sub-goal: a line for the next 8 weeks with the tray', !!q('.mt-box .r19-tray') && q('.mt-box').dataset.b === day(56) && /No deadline/.test(txt('.mt-end.r')));
  q('[data-act=r19-spread]').click(); await wait(40);
  ok('no deadline: the preview says "next 8 weeks"', /8 weeks/.test(txt('.pop')));
  q('.pop [data-x=apply]').click(); await wait(150);
  ok('no deadline: Apply dates them', ms('p3', 'n1').date === day(15) && ms('p3', 'n3').date === day(43));
  await undo();
  await openGoal('p4');
  ok('no sub-goals, no deadline: no timeline, no errors', !q('.mt-box') && !errs.length, errs.join(' | '));
  await openGoal('p5');
  ok('ongoing: the tray works', !!q('.r19-chip[data-id=o2]'));
  await openGoal('pc');
  ok('completed goal: no tray, no handles', !q('.r19-chip') && !q('.r19-hd') && !q('.r19-tray'));

  // phone
  Object.defineProperty(w, 'innerWidth', { value: 390, configurable: true }); w.localStorage.removeItem('gc_r18_tl'); w.__gcTest.r18.state.mem = {};
  await openGoal('p1');
  ok('phone: a small goal shows the List (round 23), its undated sub-goals in "No date yet"', !q('.mt') && !!q('.r23-pl') && qa('.r19-dp').length === 3);
  await openGoal('p2');
  ok('phone: a big goal opens in List, with the "No date yet" group', !!q('.r23-pl') && !!q('.r19-dp'));
  Object.defineProperty(w, 'innerWidth', { value: 1024, configurable: true });

  ok('no new saved fields', ['p1', 'p2', 'p3'].every(id => Object.keys(G(id)).every(k => !/r19|tray/.test(k)) && G(id).milestones.every(m => Object.keys(m).every(k => ['id', 'title', 'date', 'hours', 'done'].indexOf(k) >= 0))));
  ok('no script errors', !errs.length, errs.join(' | '));
  console.log(fail ? fail + ' FAILED' : 'ALL OK');
  process.exit(fail ? 1 : 0);
})();
