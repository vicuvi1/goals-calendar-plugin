// Phase 11 tests: Goal Resources & Links Hub (safeUrl XSS block, pin/remove link),
// Full Multi-Step Starter Blueprints (preview, create milestones + starter tasks + daily habit),
// and Life & Goal Balance check (stacked bar, dominant/neglected goal detection).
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

async function run() {
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'https://goals-calendar-mu.vercel.app/',
    beforeParse(w) { w.scrollTo = () => {}; },
  });
  const w = dom.window, doc = w.document;
  await wait(280);

  // 1. safeUrl sanitization (auto-https, reject javascript:/data:)
  ok('safeUrl accepts https and bare domains, rejects javascript: and data:',
    w.__gcTest.safeUrl('ankiweb.net/decks') === 'https://ankiweb.net/decks' &&
    w.__gcTest.safeUrl('https://example.com/cv') === 'https://example.com/cv' &&
    w.__gcTest.safeUrl('javascript:alert(1)') === '' &&
    w.__gcTest.safeUrl('data:text/html,hi') === '');

  // 2. Open Starter Blueprints from Goals welcome screen and launch Spanish B2 blueprint
  doc.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  const bpBtn = doc.querySelector('[data-act="blueprints"]');
  ok('Goals welcome screen shows Full starter blueprints button', !!bpBtn);
  if (bpBtn) bpBtn.click();
  await wait(40);
  const pickEs = doc.querySelector('[data-bp-pick="spanish_b2"]');
  ok('Blueprints gallery lists Spanish B2 plan', !!pickEs);
  if (pickEs) pickEs.click();
  await wait(40);
  doc.getElementById('bp-title').value = 'Spanish B2 Blueprint';
  doc.querySelector('[data-bp-go]').click();
  await wait(260);

  const viewText = doc.getElementById('view').textContent;
  ok('Blueprint created goal with milestones, starter tasks, and Language skill mode',
    viewText.includes('Spanish B2 Blueprint') &&
    viewText.includes('Solid B1 grammar') &&
    viewText.includes('Take a 20-min placement test') &&
    viewText.includes('Skill balance'));

  // Verify suggested daily habit was also added
  doc.querySelector('.tab[data-tab="today"]').click();
  await wait(60);
  ok('Blueprint optionally created linked daily habit on Today',
    doc.getElementById('view').textContent.includes('15m Spanish flashcards'));

  // 3. Test Pinned Links & Resources Hub inside Goal Detail
  doc.querySelector('.tab[data-tab="goals"]').click();
  await wait(40);
  doc.querySelector('[data-act="open-goal"]').click();
  await wait(60);

  doc.getElementById('gr-title').value = 'Anki Spanish Deck';
  doc.getElementById('gr-url').value = 'ankiweb.net/decks';
  doc.querySelector('#gr-form button[type="submit"]').click();
  await wait(100);
  const resLink = doc.querySelector('.res-chip a');
  ok('Pinned link renders with safe https href and rel=noopener noreferrer',
    !!resLink && resLink.getAttribute('href') === 'https://ankiweb.net/decks' &&
    resLink.getAttribute('rel') === 'noopener noreferrer');

  // Remove pinned link
  const resDel = doc.querySelector('[data-act="res-del"]');
  if (resDel) resDel.click();
  await wait(80);
  ok('Removing a pinned link updates the Resources card', !doc.querySelector('.res-chip'));

  // 4. Create a second goal via Blueprint (Second Job) and test Life & Goal Balance check
  await w.__gcTest.applyBlueprint('second_job', { title: 'Second Job', addHabit: false });
  await wait(220);

  // Log 4 hours on Spanish B2 today and 0 on Second Job
  const db = JSON.parse(w.localStorage.getItem('gc_web_db_v1'));
  const esProj = db.projects.find(p => p.title === 'Spanish B2 Blueprint');
  const esTask = db.tasks.find(t => t.projectId === esProj.id);
  esTask.timeSpent = 4 * 3600000;
  esTask.timeSpentOnDay = { [day(0)]: 4 * 3600000 };
  w.localStorage.setItem('gc_web_db_v1', JSON.stringify(db));
  await w.__gcTest.reload(true);
  await wait(100);

  const lb = w.__gcTest.lifeBalanceData([day(-6), day(6)]);
  ok('lifeBalanceData detects Spanish B2 at 100% dominant and Second Job neglected',
    lb.dominant && lb.dominant.title === 'Spanish B2 Blueprint' && lb.dominant.pct === 100 &&
    lb.neglected.length === 1 && lb.neglected[0].title === 'Second Job',
    JSON.stringify({ dom: lb.dominant && lb.dominant.title, neg: lb.neglected.map(x => x.title) }));

  doc.querySelector('.tab[data-tab="review"]').click();
  await wait(60);
  const rvText = doc.getElementById('view').textContent;
  ok('Week review renders Life & goal balance card with imbalance nudge',
    rvText.includes('Life & goal balance') &&
    rvText.includes('took 100% of your week') &&
    rvText.includes('Second Job'));

  console.log('\n' + (fail ? fail + ' FAILED' : 'ALL PHASE 11 CHECKS PASSED'));
  process.exit(fail ? 1 : 0);
}

run().catch(e => { console.error(e); process.exit(1); });
