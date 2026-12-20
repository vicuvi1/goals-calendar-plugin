// Safe real-app verification helper for the 4 previously-unverified Super Productivity actions.
// Run ONLY against a test profile of Super Productivity started with:
//   "Super Productivity.exe" --user-data-dir=.tmp\test-profile --remote-debugging-port=9444
// Usage: node dev/real-app-check.js [port=9444]
const port = process.argv[2] || '9444';

async function main() {
  const list = await (await fetch('http://127.0.0.1:' + port + '/json')).json();
  const pg = list.find(t => t.type === 'page');
  if (!pg) throw new Error('No Super Productivity page found on port ' + port);
  const ws = new WebSocket(pg.webSocketDebuggerUrl);
  let id = 0;
  const pend = {};
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; }
  };
  await new Promise(r => { ws.onopen = r; });
  const send = (method, params = {}) => new Promise(r => {
    const i = ++id;
    pend[i] = r;
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const evalInIframe = async expr => {
    const wrapped = `(async () => {
      const f = document.querySelector('iframe');
      if (!f || !f.contentWindow || !f.contentWindow.PluginAPI) {
        return { error: 'Open Goals & Calendar view first so the plugin iframe is mounted.' };
      }
      const API = f.contentWindow.PluginAPI;
      ${expr}
    })()`;
    const r = await send('Runtime.evaluate', { expression: wrapped, awaitPromise: true, returnByValue: true });
    return r.result && r.result.result ? r.result.result.value : r;
  };

  console.log('Checking PluginAPI surface inside live Super Productivity iframe on port', port);
  const report = await evalInIframe(`
    const out = { methods: {}, tests: {} };
    ['getDayContext','addProject','updateProject','addTask','updateTask','addTaskRepeatCfg','startTracking','getAppState','listSyncedDataKeys','notify'].forEach(k => {
      out.methods[k] = typeof API[k] === 'function';
    });
    const dc = API.getDayContext ? await API.getDayContext() : null;
    out.dayContext = dc;
    const today = (dc && dc.todayStr) || new Date().toISOString().slice(0, 10);
    // 1. Test addProject
    const pid = await API.addProject({ title: '__GC_SELFTEST_DELETE_ME__' });
    out.tests.addProject = { ok: !!pid, pid };
    // 2. Test addTask + addTaskRepeatCfg
    const tid = await API.addTask({ title: '__GC_TEST_TASK__', projectId: typeof pid === 'string' ? pid : pid.id, dueDay: today, timeEstimate: 15 * 60000, isIgnoreShortSyntax: true });
    out.tests.addTask = { ok: !!tid, tid };
    if (API.addTaskRepeatCfg && tid) {
      try {
        const rid = await API.addTaskRepeatCfg(tid, { quickSetting: 'CUSTOM', repeatCycle: 'WEEKLY', repeatEvery: 1, startDate: today, monday: true });
        out.tests.addTaskRepeatCfg = { ok: !!rid, rid };
      } catch (e) { out.tests.addTaskRepeatCfg = { ok: false, error: String(e) }; }
    }
    // 3. Test startTracking
    if (API.startTracking && tid) {
      try { await API.startTracking(tid); out.tests.startTracking = { ok: true }; }
      catch (e) { out.tests.startTracking = { ok: false, error: String(e) }; }
    }
    return out;
  `);

  console.log(JSON.stringify(report, null, 2));
  ws.close();
}

main().catch(e => { console.error(e); process.exit(1); });
