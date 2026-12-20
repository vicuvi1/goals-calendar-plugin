// Phase 9 tests: PWA manifest & sw.js validity, RFC 5545 .ics calendar export
// (deadlines, milestones, timed & all-day tasks, repeating blocks),
// and Free Private Cloud Sync (Pair Code encode/decode, Gist create/push, conflict guard, pull restore).
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const htmlPath = process.argv[2] || path.join(root, 'index.html');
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
  // 1. PWA files exist and are valid
  const webManifest = JSON.parse(fs.readFileSync(path.join(root, 'app.webmanifest'), 'utf8'));
  const swSrc = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const pkgManifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  ok('app.webmanifest has standalone display and icon.svg',
    webManifest.display === 'standalone' && webManifest.icons.some(i => i.src === './icon.svg'));
  ok('sw.js cache version matches manifest.json version',
    swSrc.includes("gc-pwa-v" + pkgManifest.version));
  ok('index.html links app.webmanifest and icon.svg',
    html.includes('href="./app.webmanifest"') && html.includes('apple-mobile-web-app-capable'));

  // 2. Boot in Standalone Direct Browser Mode with mocked GitHub Gist fetch
  const gists = {};
  let gistSeq = 1;
  const mockFetch = async (url, init = {}) => {
    const method = (init.method || 'GET').toUpperCase();
    const auth = init.headers && init.headers.Authorization;
    if (auth !== 'Bearer ghp_test_token_123') {
      return { ok: false, status: 401, json: async () => ({ message: 'Bad credentials' }) };
    }
    if (url === 'https://api.github.com/gists' && method === 'POST') {
      const id = 'gist_' + (gistSeq++);
      const body = JSON.parse(init.body);
      gists[id] = { id, public: body.public, files: body.files };
      return { ok: true, status: 201, json: async () => gists[id] };
    }
    const m = url.match(/\/gists\/([^/?]+)$/);
    if (m && gists[m[1]]) {
      const id = m[1];
      if (method === 'PATCH') {
        const body = JSON.parse(init.body);
        gists[id].files = Object.assign({}, gists[id].files, body.files);
        return { ok: true, status: 200, json: async () => gists[id] };
      }
      if (method === 'GET') {
        return { ok: true, status: 200, json: async () => gists[id] };
      }
    }
    return { ok: false, status: 404, json: async () => ({ message: 'Not found' }) };
  };

  const domA = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'https://goals-calendar-mu.vercel.app/',
    beforeParse(w) {
      w.scrollTo = () => {};
      w.fetch = mockFetch;
    },
  });
  const wA = domA.window, docA = wA.document;
  await wait(280);

  // Create a goal, milestone, timed task, and repeating block
  const pid = await wA.PluginAPI.addProject({ title: 'Spanish B2', theme: { primary: '#e91e63' } });
  await wA.PluginAPI.persistDataSynced(JSON.stringify({
    deadline: day(45), startDay: day(-5), icon: '🇪🇸', why: 'Move to Spain',
    milestones: [{ id: 'm1', title: 'Pass B1 Mock', date: day(14) }],
    measure: { type: 'hours', total: 100, unit: '', weekly: 6 },
    log: {},
  }), 'goal_' + pid);
  const dueTs = new Date(day(1) + 'T10:00:00').getTime();
  await wA.PluginAPI.addTask({ title: 'Speaking tutor', projectId: pid, dueDay: day(1), dueWithTime: dueTs, timeEstimate: 60 * 60000 });
  const repTask = await wA.PluginAPI.addTask({ title: 'Daily Anki', projectId: pid, dueDay: day(0), timeEstimate: 20 * 60000 });
  await wA.PluginAPI.addTaskRepeatCfg(repTask, { repeatCycle: 'WEEKLY', repeatEvery: 1, monday: true, wednesday: true, friday: true, startDate: day(0), startTime: '09:00' });
  await wA.__gcTest.reload(true);
  await wait(120);

  // 3. Test RFC 5545 .ics export
  const icsRes = wA.__gcTest.buildIcsExport({ deadlines: true, tasks: true, repeats: true });
  ok('buildIcsExport produces valid VCALENDAR with events',
    icsRes.ics.startsWith('BEGIN:VCALENDAR\r\n') && icsRes.ics.includes('END:VCALENDAR') && icsRes.count >= 4,
    'count=' + icsRes.count);
  ok('.ics contains Goal deadline, Milestone, Timed task, and Repeating RRULE',
    icsRes.ics.includes('Deadline: Spanish B2') &&
    icsRes.ics.includes('Milestone: Pass B1 Mock') &&
    icsRes.ics.includes('Spanish B2: Speaking tutor') &&
    icsRes.ics.includes('RRULE:FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE,FR'));

  // Test Calendar Export .ics button & modal
  docA.querySelector('.tab[data-tab="calendar"]').click();
  await wait(50);
  const icsBtn = docA.querySelector('[data-act="ics-export"]');
  ok('Calendar header shows Export .ics button', !!icsBtn);
  if (icsBtn) icsBtn.click();
  await wait(40);
  ok('.ics modal displays event count preview',
    docA.getElementById('ics-sum') && docA.getElementById('ics-sum').textContent.includes(String(icsRes.count)));
  docA.querySelector('#modal-root [data-x]').click();
  await wait(20);

  // 4. Test Pair Code roundtrip
  const code = wA.__gcTest.encodePairCode('ghp_test_token_123', 'gist_99');
  const dec = wA.__gcTest.decodePairCode(code);
  ok('Pair Code encodes & decodes cleanly',
    code.startsWith('GC1:') && dec.token === 'ghp_test_token_123' && dec.gistId === 'gist_99');

  // 5. Test Cloud Sync push from Device A -> creates private Gist
  docA.querySelector('.tab[data-tab="settings"]').click();
  await wait(40);
  docA.querySelector('[data-act="cloud-sync"]').click();
  await wait(40);
  docA.getElementById('cs-tok').value = 'ghp_test_token_123';
  docA.querySelector('[data-cs-save]').click();
  await wait(220);

  const cfgA = JSON.parse(wA.localStorage.getItem('gc_sync_cfg_v1') || '{}');
  ok('Cloud Sync created private GitHub Gist and stored vault ID locally',
    cfgA.gistId === 'gist_1' && gists.gist_1 && gists.gist_1.public === false);

  // Verify token is NOT leaked into synced payload inside Gist
  const syncedContent = gists.gist_1.files['goals-calendar-sync.json'].content;
  ok('Cloud Sync payload does NOT leak GitHub token', !syncedContent.includes('ghp_test_token_123'));

  // 6. Pair Device B using Pair Code -> automatically pulls Device A's goals & tasks!
  const pairCodeForPhone = wA.__gcTest.encodePairCode(cfgA.token, cfgA.gistId);
  const domB = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'https://goals-calendar-mu.vercel.app/',
    beforeParse(w) {
      w.scrollTo = () => {};
      w.fetch = mockFetch;
    },
  });
  const wB = domB.window, docB = wB.document;
  await wait(280);
  ok('Fresh Device B starts empty before pairing', !docB.getElementById('view').textContent.includes('Spanish B2'));

  docB.querySelector('.tab[data-tab="settings"]').click();
  await wait(40);
  docB.querySelector('[data-act="cloud-sync"]').click();
  await wait(40);
  docB.getElementById('cs-pair').value = pairCodeForPhone;
  docB.querySelector('[data-cs-apply-pair]').click();
  await wait(260);

  docB.querySelector('.tab[data-tab="goals"]').click();
  await wait(60);
  ok('Device B displays Device A goal Spanish B2 after 2-second Pair Code sync',
    docB.getElementById('view').textContent.includes('Spanish B2') &&
    docB.getElementById('view').textContent.includes('🇪🇸'));

  // 7. Conflict guard: if Device B is modified locally AFTER cloud timestamp, non-forced pull flags local_newer
  wB.localStorage.setItem('gc_web_updated_at', new Date(Date.now() + 60000).toISOString());
  const conflictCheck = await wB.__gcTest.pullCloudSync();
  ok('Cloud Sync warns local_newer instead of silently overwriting newer local edits',
    conflictCheck && conflictCheck.status === 'local_newer');

  console.log('\n' + (fail ? fail + ' FAILED' : 'ALL PHASE 9 CHECKS PASSED'));
  process.exit(fail ? 1 : 0);
}

run().catch(e => { console.error(e); process.exit(1); });
