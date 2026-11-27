// End-to-end check against the real database: sign-in, saving, sync between two "devices", privacy between accounts.
// usage: GC_TEST_A=email GC_TEST_B=email GC_TEST_PIN=pin node test/e2e.js
// The two accounts must already exist with the password 'gc-pin-<pin>'. Never point A at the real account: it is emptied first.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const dist = path.join(__dirname, '..', 'dist'), shots = path.join(__dirname, 'shots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(dist, p);
  if (!f.startsWith(dist) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
let fails = 0;
const ok = (c, name) => { console.log((c ? 'PASS ' : 'FAIL ') + name); if (!c) fails++; };
const { GC_TEST_A: A, GC_TEST_B: B, GC_TEST_PIN: PIN } = process.env;

(async () => {
  await new Promise(r => server.listen(4173, '127.0.0.1', r));
  fs.mkdirSync(shots, { recursive: true });
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined;
  const browser = await chromium.launch({ proxy });
  const errors = [];
  async function device(email, opts) {
    const ctx = await browser.newContext(opts || { viewport: { width: 1360, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await ctx.addInitScript(acc => { window.GC_TEST_ACCOUNT = acc; }, email || A);
    await page.goto('http://127.0.0.1:4173/');
    await page.waitForSelector('#auth:not([hidden])');
    if (email) {
      await page.fill('#auth-pin', PIN); await page.click('#auth-go');
      await page.waitForSelector('#shell:not([hidden])', { timeout: 30000 });
      await page.waitForFunction(() => window.__gcTest && !/^Loading/.test(document.getElementById('view').textContent), null, { timeout: 30000 });
    }
    return { ctx, page };
  }
  const openTask = async (page, title) => { const id = await page.evaluate(async t => (await window.PluginAPI.getTasks()).find(x => x.title === t).id, title); await page.click('[data-act=move][data-id="' + id + '"]'); };
  const saved = page => page.waitForFunction(() => window.__gcWeb.state().status === 'saved' && !window.__gcWeb.state().outbox, null, { timeout: 20000 });

  // sign-in screen and a wrong password
  const anon = await device(null);
  await anon.page.screenshot({ path: path.join(shots, 'signin.png') });
  await anon.page.fill('#auth-pin', '0000'); await anon.page.click('#auth-go');
  await anon.page.waitForSelector('#auth-msg.err:not([hidden])', { timeout: 20000 });
  ok(/Wrong PIN/.test(await anon.page.textContent('#auth-msg')), 'a wrong PIN is refused');
  await anon.ctx.close();

  // device 1: create a goal with tasks
  const d1 = await device(A);
  ok(await d1.page.locator('.tab[data-tab=today]').isVisible(), 'app opens after sign-in');
  // start from an empty test account, whatever an earlier interrupted run left behind
  await d1.page.evaluate(async () => { const P = window.PluginAPI; for (const p of await P.getAllProjects()) if (p.id !== 'INBOX_PROJECT') await P.deleteProject(p.id); for (const t of await P.getTasks()) await P.deleteTask(t.id); await window.__gcWeb.flush(); });
  const ids = await d1.page.evaluate(async () => {
    const P = window.PluginAPI, pad = n => String(n).padStart(2, '0'), day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
    const pid = await P.addProject({ title: 'Reach B2 level in Spanish' });
    await P.updateProject(pid, { theme: { primary: '#e91e63' } });
    await P.persistDataSynced(JSON.stringify({ deadline: day(120), startDay: day(-30), why: 'So I can work in Spain.', milestones: [], taskMs: {}, measure: { type: 'hours', total: 150, unit: '', weekly: 6 }, log: {}, completed: false, category: 'Study', priority: 1 }), 'goal_' + pid);
    const t1 = await P.addTask({ title: 'Grammar: subjunctive unit 4', projectId: pid, timeEstimate: 45 * 60000, dueDay: day(0) });
    const t2 = await P.addTask({ title: 'Listening: podcast episode', projectId: pid, timeEstimate: 30 * 60000, dueDay: day(0) });
    const t3 = await P.addTask({ title: 'Vocabulary deck', projectId: pid, timeEstimate: 20 * 60000, dueDay: day(1) });
    await P.updateTask(t3, { isDone: true });
    const rp = await P.addTask({ title: 'Study session', projectId: pid, timeEstimate: 45 * 60000, dueDay: day(0) });
    const sch = { quickSetting: 'CUSTOM', repeatCycle: 'WEEKLY', repeatEvery: 1, startDate: day(0) };
    ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].forEach(n => { sch[n] = true; });
    await P.addTaskRepeatCfg(rp, sch);
    return { pid, t1, t2, t3 };
  });
  await saved(d1.page);
  await d1.page.reload(); await d1.page.waitForFunction(() => window.__gcTest && !/^Loading/.test(document.getElementById('view').textContent));
  ok(await d1.page.getByText('Grammar: subjunctive unit 4').first().isVisible(), 'new task shows on Today');
  await d1.page.screenshot({ path: path.join(shots, 'today.png') });

  // timer
  await d1.page.evaluate(id => window.PluginAPI.startTracking(id), ids.t1);
  await d1.page.waitForSelector('#timer:not([hidden])');
  await d1.page.waitForTimeout(3200);
  ok(/0:0[2-5]/.test(await d1.page.textContent('#timer-time')), 'timer counts in the top bar');
  await d1.page.screenshot({ path: path.join(shots, 'timer.png'), clip: { x: 0, y: 0, width: 1360, height: 60 } });
  await d1.page.click('#timer-stop');
  const spent = await d1.page.evaluate(async id => (await window.PluginAPI.getTasks()).find(t => t.id === id).timeSpent, ids.t1);
  ok(spent >= 2500 && spent < 8000, 'stopping the timer adds the time to the task (' + spent + ' ms)');
  await saved(d1.page);

  // device 2, same account: sees everything, and changes travel both ways without reloading
  const d2 = await device(A, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  ok(await d2.page.getByText('Listening: podcast episode').first().isVisible(), 'second device shows the same tasks');
  await d2.page.screenshot({ path: path.join(shots, 'phone-today.png') });
  await d2.page.evaluate(async pid => { const d = new Date(), p = n => String(n).padStart(2, '0'); await window.PluginAPI.addTask({ title: 'Added on the phone', projectId: pid, dueDay: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) }); await window.__gcTest.reload(); }, ids.pid);
  await saved(d2.page);
  let live = true;
  try { await d1.page.getByText('Added on the phone').first().waitFor({ timeout: 15000 }); } catch (e) { live = false; }
  ok(live, 'a task added on device 2 appears on device 1 by itself');

  // rename and delete from the task dialog (web-only buttons)
  await openTask(d1.page, 'Added on the phone');
  await d1.page.waitForSelector('#modal-root [data-ed]');
  await d1.page.click('#modal-root [data-ed]');
  await d1.page.fill('#et-title', 'Renamed on the computer'); await d1.page.click('#et button[type=submit]');
  await d1.page.getByText('Renamed on the computer').first().waitFor({ timeout: 5000 });
  ok(true, 'task can be renamed');
  await saved(d1.page);
  let renamed = true;
  try { await d2.page.getByText('Renamed on the computer').first().waitFor({ timeout: 15000 }); } catch (e) { renamed = false; }
  ok(renamed, 'the new name reaches device 2');
  await openTask(d1.page, 'Renamed on the computer');
  await d1.page.click('#modal-root [data-del]');
  await d1.page.waitForFunction(() => !document.querySelector('#view').textContent.includes('Renamed on the computer'));
  await saved(d1.page);
  let gone = true;
  try { await d2.page.waitForFunction(() => !document.querySelector('#view').textContent.includes('Renamed on the computer'), null, { timeout: 15000 }); } catch (e) { gone = false; }
  ok(gone, 'a deleted task disappears on device 2');

  // offline: the change is kept, then sent when the connection returns
  await d1.page.evaluate(() => navigator.serviceWorker.ready); await d1.page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
  await d1.ctx.setOffline(true);
  await d1.page.evaluate(async pid => { await window.PluginAPI.addTask({ title: 'Written without internet', projectId: pid }); await window.__gcTest.reload(); }, ids.pid);
  await d1.page.waitForFunction(() => window.__gcWeb.state().status === 'offline');
  ok((await d1.page.evaluate(() => window.__gcWeb.state().outbox)) === 1, 'offline change waits on the device');
  await d1.page.reload(); await d1.page.waitForFunction(() => window.__gcTest && !/^Loading/.test(document.getElementById('view').textContent));
  ok((await d1.page.evaluate(async () => (await window.PluginAPI.getTasks()).some(t => t.title === 'Written without internet'))), 'the app opens without internet and still has the offline change');
  await d1.ctx.setOffline(false);
  await d1.page.evaluate(() => window.dispatchEvent(new Event('online')));
  await saved(d1.page);
  ok(true, 'offline change is sent once back online');

  // goals page, goal page, dark look
  await d1.page.click('.tab[data-tab=goals]'); await d1.page.waitForSelector('.goal-card');
  await d1.page.screenshot({ path: path.join(shots, 'goals.png') });
  await d1.page.click('.goal-card'); await d1.page.waitForSelector('[data-act=rename-goal]');
  await d1.page.screenshot({ path: path.join(shots, 'goal.png'), fullPage: true });
  await d1.page.click('#account'); await d1.page.click('#theme-btn'); await d1.page.click('#theme-btn');
  await d1.page.screenshot({ path: path.join(shots, 'goal-dark.png') });
  await d1.page.keyboard.press('Escape'); await d1.page.mouse.click(400, 500);
  for (const tab of ['calendar', 'year', 'review', 'guide', 'settings']) { await d1.page.click('.tab[data-tab=' + tab + ']'); await d1.page.waitForTimeout(250); }
  await d1.page.click('.tab[data-tab=calendar]'); await d1.page.waitForTimeout(300);
  await d1.page.screenshot({ path: path.join(shots, 'calendar-dark.png') });

  // another account sees nothing of this
  const other = await device(B);
  const seen = await other.page.evaluate(async () => ({ t: (await window.PluginAPI.getTasks()).length, p: (await window.PluginAPI.getAllProjects()).length }));
  ok(seen.t === 0 && seen.p === 1, 'a different account sees none of it');
  const stolen = await other.page.evaluate(async cfg => {
    const k = Object.keys(localStorage).find(x => x.includes('auth-token')), tok = JSON.parse(localStorage.getItem(k)).access_token;
    const r = await fetch(cfg.url + '/rest/v1/goals_items?select=id', { headers: { apikey: cfg.key, authorization: 'Bearer ' + tok } }); return (await r.json()).length;
  }, await other.page.evaluate(() => window.GC_CONFIG));
  ok(stolen === 0, 'asking the database directly as another account returns nothing');

  // delete the goal: tasks go with it, on both devices
  await d1.page.click('.tab[data-tab=goals]'); await d1.page.click('.goal-card'); await d1.page.click('[data-act=delete-goal]'); await d1.page.click('#modal-root [data-ok]');
  await d1.page.waitForFunction(() => !document.getElementById('view').textContent.includes('Reach B2 level in Spanish'), null, { timeout: 8000 });
  await saved(d1.page);
  ok((await d1.page.evaluate(async () => (await window.PluginAPI.getTasks()).length)) === 0, 'deleting a goal removes its tasks');

  // sign out
  await d1.page.click('#account'); await d1.page.click('#signout-btn');
  await d1.page.waitForSelector('#auth:not([hidden])', { timeout: 15000 });
  ok(true, 'locking returns to the PIN screen');

  ok(errors.length === 0, 'no errors in the browser' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  await browser.close(); server.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('TEST CRASHED', e); process.exit(2); });
