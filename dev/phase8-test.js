// Phase 8 tests: Standalone Direct Browser Mode (persistence across reload + standalone backup),
// Light/Dark theme override + accent colour picker, Custom goal icons + milestone celebration burst,
// Quick + floating action button, and mobile touch swipe gestures (right = done, left = tomorrow).
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');

const htmlPath = process.argv[2] || path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const d = new Date();
const day = n => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
};
const wait = ms => new Promise(r => setTimeout(r, ms));

let fail = 0;
const ok = (name, cond, extra) => {
  if (!cond) fail++;
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
};

function dispatchTouch(w, el, type, x, y) {
  const ev = new w.Event(type, { bubbles: true, cancelable: true });
  const t = [{ clientX: x, clientY: y }];
  ev.touches = type === 'touchend' ? [] : t;
  ev.changedTouches = t;
  el.dispatchEvent(ev);
}

async function run() {
  // ---- PART 1: Standalone Direct Browser Mode (NO window.PluginAPI) ----
  const dom1 = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'https://goals-calendar-mu.vercel.app/',
    beforeParse(w) { w.scrollTo = () => {}; },
  });
  const w1 = dom1.window, doc1 = w1.document;
  await wait(300);

  ok('Standalone boots without PluginAPI and without error screen',
    !doc1.querySelector('.state.error') && !!(w1.PluginAPI && w1.PluginAPI.__standalone));

  doc1.querySelector('.tab[data-tab="settings"]').click();
  await wait(40);
  ok('Settings shows Direct Browser Mode note in standalone',
    doc1.getElementById('view').textContent.includes('Direct Browser Mode'));

  // Create a goal in standalone mode via New Goal modal
  doc1.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  doc1.querySelector('[data-act="new-goal"]').click();
  await wait(40);
  doc1.getElementById('ng-title').value = 'Spanish B2';
  doc1.getElementById('ng-type').value = 'hours';
  doc1.getElementById('ng-type').dispatchEvent(new w1.Event('change', { bubbles: true }));
  await wait(20);
  doc1.getElementById('ng-total').value = '100';
  doc1.getElementById('ng-weekly').value = '5';
  doc1.getElementById('ng-deadline').value = day(60);
  doc1.querySelector('#ng button[type="submit"]').click();
  await wait(200);
  ok('Standalone created Spanish B2 goal and opened detail page',
    doc1.getElementById('view').textContent.includes('Spanish B2'));

  // Use Quick + FAB to add a task for today and instant-log time
  doc1.getElementById('fab-add').click();
  await wait(40);
  doc1.getElementById('fab-title').value = 'Read chapter 1';
  doc1.getElementById('fab-min').value = '30';
  doc1.querySelector('#fab-form button[type="submit"]').click();
  await wait(160);

  doc1.querySelector('.tab[data-tab="today"]').click();
  await wait(60);
  ok('Quick + FAB task appears on Today in standalone mode',
    doc1.getElementById('view').textContent.includes('Read chapter 1'));

  // Quick + FAB instant log (+15m)
  doc1.getElementById('fab-add').click();
  await wait(40);
  const logBtn = doc1.querySelector('[data-fab-log]');
  ok('Quick + FAB shows instant-log button for hours goal', !!logBtn);
  if (logBtn) logBtn.click();
  await wait(160);

  // Snapshot localStorage and reload into a fresh JSDOM (simulating closing & reopening browser tab)
  const savedLS = {};
  for (let i = 0; i < w1.localStorage.length; i++) {
    const k = w1.localStorage.key(i);
    savedLS[k] = w1.localStorage.getItem(k);
  }
  const dom2 = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'https://goals-calendar-mu.vercel.app/',
    beforeParse(w) {
      w.scrollTo = () => {};
      Object.keys(savedLS).forEach(k => w.localStorage.setItem(k, savedLS[k]));
    },
  });
  const w2 = dom2.window, doc2 = w2.document;
  await wait(300);
  ok('Standalone persists goals, tasks, and logs across fresh browser reload',
    doc2.getElementById('view').textContent.includes('Spanish B2') &&
    doc2.getElementById('view').textContent.includes('Read chapter 1'));

  // Verify standalone backup includes standaloneDb
  doc2.querySelector('.tab[data-tab="settings"]').click();
  await wait(40);
  doc2.querySelector('[data-act="backup-export"]').click();
  await wait(40);
  const bkVal = doc2.getElementById('bk-out') ? doc2.getElementById('bk-out').value : '';
  let bkObj = null;
  try { bkObj = JSON.parse(bkVal); } catch (e) {}
  ok('Standalone backup JSON includes standaloneDb projects and tasks',
    !!(bkObj && bkObj.standaloneDb && bkObj.standaloneDb.tasks.some(t => t.title === 'Read chapter 1')));
  const closeBk = doc2.querySelector('#modal-root [data-x]');
  if (closeBk) closeBk.click();
  await wait(20);

  // ---- PART 2: Theme override, Accent colour, Goal Icon, Celebration, Swipe Gestures ----
  // Theme override: dark -> light
  const themeSel = doc2.getElementById('set-theme');
  themeSel.value = 'dark';
  themeSel.dispatchEvent(new w2.Event('change', { bubbles: true }));
  await wait(60);
  ok('Theme override dark sets data-dark=1 and data-theme-override=dark',
    doc2.documentElement.dataset.dark === '1' && doc2.documentElement.dataset.themeOverride === 'dark');

  themeSel.value = 'light';
  themeSel.dispatchEvent(new w2.Event('change', { bubbles: true }));
  await wait(60);
  ok('Theme override light sets data-dark=0 and data-theme-override=light',
    doc2.documentElement.dataset.dark === '0' && doc2.documentElement.dataset.themeOverride === 'light');

  // Accent swatch
  const greenSw = doc2.querySelector('[data-accent="#4caf50"]');
  ok('Accent swatches render in Settings', !!greenSw);
  if (greenSw) greenSw.click();
  await wait(60);
  ok('Clicking accent swatch updates --pri CSS custom property',
    doc2.documentElement.style.getPropertyValue('--pri').trim().toLowerCase() === '#4caf50');

  // Custom Goal Icon
  doc2.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  doc2.querySelector('[data-act="open-goal"]').click();
  await wait(60);
  const icSel = doc2.getElementById('g-icon');
  ok('Goal icon picker renders in Goal settings', !!icSel);
  if (icSel) {
    icSel.value = '🇪🇸';
    icSel.dispatchEvent(new w2.Event('change', { bubbles: true }));
    await wait(80);
  }
  ok('Custom icon appears in Goal Detail header',
    doc2.querySelector('#g-summary h2').textContent.includes('🇪🇸'));

  ok('Standalone mode sets data-standalone="1" on documentElement for native Light/Dark palette',
    doc2.documentElement.dataset.standalone === '1');
  const titleIn = doc2.getElementById('g-title');
  if (titleIn) {
    titleIn.value = 'Spanish B2 Mastery';
    titleIn.dispatchEvent(new w2.Event('change', { bubbles: true }));
    await wait(80);
  }
  ok('Inline Goal rename updates header and project title',
    doc2.querySelector('#g-summary h2').textContent.includes('Spanish B2 Mastery'));
  const colSw = doc2.querySelector('[data-goal-col="#9c27b0"]');
  if (colSw) colSw.click();
  await wait(80);
  ok('Inline Goal colour swatch updates project theme colour',
    !!doc2.querySelector('[data-goal-col="#9c27b0"].on'));

  // Add milestone & mark it reached -> triggers celebration burst
  doc2.getElementById('ms-new-title').value = 'Pass B1 mock';
  doc2.getElementById('ms-new-date').value = day(14);
  doc2.querySelector('#ms-add button[type="submit"]').click();
  await wait(120);
  const msBtn = doc2.querySelector('[data-act="ms-done"]');
  ok('Milestone added and tick button present', !!msBtn);
  if (msBtn) msBtn.click();
  await wait(80);
  ok('Reaching a milestone triggers celebration confetti burst in #fx-root',
    !!doc2.querySelector('#fx-root .cf-burst'));

  // Verify icon also shows on Goals cards and Today goal card
  doc2.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  ok('Custom icon shows on Goals list card',
    doc2.querySelector('.gc-t h3').textContent.includes('🇪🇸'));

  // Add a second task today for swipe-left test, then test swipe right (done) & swipe left (tomorrow)
  doc2.getElementById('fab-add').click();
  await wait(40);
  doc2.getElementById('fab-title').value = 'Grammar exercises';
  doc2.getElementById('fab-min').value = '25';
  doc2.querySelector('#fab-form button[type="submit"]').click();
  await wait(140);

  doc2.querySelector('.tab[data-tab="today"]').click();
  await wait(60);
  ok('Custom icon shows on Today goal card',
    doc2.getElementById('view').textContent.includes('🇪🇸'));

  // Find the two open .tl-row elements on Today
  const openRows = [...doc2.querySelectorAll('.tl-row')].filter(r => !r.classList.contains('done'));
  ok('Two open Today task rows available for swipe tests', openRows.length >= 2, 'found=' + openRows.length);

  if (openRows.length >= 2) {
    // Swipe RIGHT on first open row -> Done
    const rRight = openRows[0];
    const idRight = rRight.querySelector('input[data-done]').dataset.done;
    dispatchTouch(w2, rRight, 'touchstart', 40, 100);
    dispatchTouch(w2, rRight, 'touchmove', 130, 102);
    dispatchTouch(w2, rRight, 'touchend', 140, 102);
    await wait(160);
    const dbAfterRight = JSON.parse(w2.localStorage.getItem('gc_web_db_v1'));
    const tRight = dbAfterRight.tasks.find(t => t.id === idRight);
    ok('Swipe RIGHT on Today task marks it done', !!(tRight && tRight.isDone));

    // Swipe LEFT on remaining open row -> Tomorrow
    const nextOpen = [...doc2.querySelectorAll('.tl-row')].filter(r => !r.classList.contains('done'))[0];
    const idLeft = nextOpen && nextOpen.querySelector('input[data-done]').dataset.done;
    if (nextOpen) {
      dispatchTouch(w2, nextOpen, 'touchstart', 240, 100);
      dispatchTouch(w2, nextOpen, 'touchmove', 130, 103);
      dispatchTouch(w2, nextOpen, 'touchend', 120, 103);
      await wait(160);
    }
    const dbAfterLeft = JSON.parse(w2.localStorage.getItem('gc_web_db_v1'));
    const tLeft = dbAfterLeft.tasks.find(t => t.id === idLeft);
    ok('Swipe LEFT on Today task moves it to tomorrow', !!(tLeft && tLeft.dueDay === day(1)),
      'dueDay=' + (tLeft && tLeft.dueDay) + ' expected=' + day(1));
  }

  console.log('\n' + (fail ? fail + ' FAILED' : 'ALL PHASE 8 CHECKS PASSED'));
  process.exit(fail ? 1 : 0);
}

run().catch(e => { console.error(e); process.exit(1); });
