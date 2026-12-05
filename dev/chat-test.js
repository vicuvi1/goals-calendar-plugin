// End-to-end test of the AI chat in a real browser, with the Claude API replaced by scripted answers.
// usage: node dev/chat-test.js [dir for screenshots]
// Needs Playwright with Chromium (npm i playwright). No real API key and no network are used.
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const shots = process.argv[2] || '';
const plugin = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const mock = fs.readFileSync(path.join(__dirname, 'mock-api.js'), 'utf8');
const page0 = dark => plugin.replace('<head>', '<head><style>:root{--card-bg:' + (dark ? '#262a31' : '#fff') + ';--text-color:' + (dark ? '#e8eaed' : '#22252a') + ';--text-color-muted:' + (dark ? '#9aa0a6' : '#6b7280') +
  ';--c-primary:#5b8def;--c-contrast:#fff;--divider-color:rgba(128,128,128,.25);--is-dark-theme:' + (dark ? 1 : 0) + '}body{background:' + (dark ? '#1b1e23' : '#f3f4f6') + '}</style><script>' + mock + '</script>');

// turn a scripted answer into the server-sent events the real API streams
function sse(ans) {
  const ev = [], push = o => ev.push('event: ' + o.type + '\ndata: ' + JSON.stringify(o) + '\n\n');
  push({ type: 'message_start', message: { id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], usage: { input_tokens: 1200, cache_read_input_tokens: 4000, output_tokens: 1 } } });
  ans.content.forEach((b, i) => {
    const chunks = (s, n) => s.match(new RegExp('[\\s\\S]{1,' + n + '}', 'g')) || [''];
    if (b.type === 'text') { push({ type: 'content_block_start', index: i, content_block: { type: 'text', text: '' } }); chunks(b.text, 17).forEach(c => push({ type: 'content_block_delta', index: i, delta: { type: 'text_delta', text: c } })); }
    else if (b.type === 'thinking') { push({ type: 'content_block_start', index: i, content_block: { type: 'thinking', thinking: '', signature: '' } }); chunks(b.thinking, 11).forEach(c => push({ type: 'content_block_delta', index: i, delta: { type: 'thinking_delta', thinking: c } })); push({ type: 'content_block_delta', index: i, delta: { type: 'signature_delta', signature: b.signature } }); }
    else if (b.type === 'tool_use') { push({ type: 'content_block_start', index: i, content_block: { type: 'tool_use', id: b.id, name: b.name, input: {} } }); chunks(b.raw !== undefined ? b.raw : JSON.stringify(b.input), 9).forEach(c => push({ type: 'content_block_delta', index: i, delta: { type: 'input_json_delta', partial_json: c } })); }
    push({ type: 'content_block_stop', index: i });
  });
  push({ type: 'message_delta', delta: { stop_reason: ans.stop_reason || (ans.content.some(b => b.type === 'tool_use') ? 'tool_use' : 'end_turn') }, usage: { output_tokens: 350 } });
  push({ type: 'message_stop' });
  return ev.join('');
}

(async () => {
  const browser = await chromium.launch();
  let fails = 0;
  const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra && !cond ? ' -> ' + extra : '')); };
  for (const dark of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: +process.env.SCALE || 1 });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    const queue = [], reqs = [];
    await page.route('http://plugin.test/', r => r.fulfill({ contentType: 'text/html', body: page0(dark) }));
    await page.route('https://api.anthropic.com/**', async r => {
      const rq = r.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (rq.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (rq.url().indexOf('/v1/models') > 0) return r.fulfill({ status: rq.headers()['x-api-key'] === 'sk-ant-good' ? 200 : 401, headers: cors, contentType: 'application/json', body: '{"data":[],"error":{"message":"invalid x-api-key"}}' });
      const body = JSON.parse(rq.postData()); reqs.push({ body, headers: rq.headers() });
      const ans = queue.shift();
      if (!ans) return r.fulfill({ status: 500, headers: cors, contentType: 'application/json', body: '{"error":{"message":"test queue empty"}}' });
      if (ans.status) return r.fulfill({ status: ans.status, headers: cors, contentType: 'application/json', body: JSON.stringify({ error: { message: ans.message } }) });
      return r.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'text/event-stream' }, cors), body: sse(ans) });
    });
    await page.goto('http://plugin.test/');
    await page.waitForSelector('.tab.active');
    const day = n => page.evaluate(k => { const x = new Date(); x.setDate(x.getDate() + k); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }, n);
    const idle = () => page.waitForFunction(() => !window.__gcChat.CH.busy);
    const shot = async n => { if (shots) await page.screenshot({ path: path.join(shots, 'chat-' + n + (dark ? '-dark' : '-light') + '.png') }); };
    const last = () => reqs[reqs.length - 1];
    const results = rq => rq.body.messages[rq.body.messages.length - 1].content.filter(b => b.type === 'tool_result');

    ok('a chat button floats on other pages', await page.locator('#ch-fab').isVisible());
    await page.click('#ch-fab');
    ok('it opens the chat and hides itself there', await page.locator('#ch-root').count() === 1 && !(await page.locator('#ch-fab').isVisible()));
    await page.click('[data-tab=today]'); await page.click('[data-tab=chat]');
    ok('setup screen without a key', await page.locator('#ch-key').count() === 1);
    await shot('0-setup');
    await page.fill('#ch-key', 'sk-ant-bad'); await page.click('[data-act=ai-key-save]');
    await page.waitForFunction(() => /did not accept/.test(document.getElementById('ch-key-msg').textContent));
    ok('bad key is refused with a clear message', true);
    await page.fill('#ch-key', 'sk-ant-good'); await page.click('[data-act=ai-key-save]');
    await page.waitForSelector('.ch-sugg');
    ok('good key connects and shows suggestions', await page.locator('.ch-sg').count() === 6);
    await shot('1-empty');

    // 1. a question: Claude reads the overview, then answers with a report
    queue.push({ content: [{ type: 'thinking', thinking: 'The user asks how the week is going. I should look at the goals first.', signature: 'sig1' }, { type: 'tool_use', id: 'tu1', name: 'get_overview', input: {} }] });
    queue.push({ content: [{ type: 'text', text: '## This week\n\nYou are **behind on Spanish** but fine on the rest.\n\n| Goal | Done | Target |\n|---|---|---|\n| Spanish | 1.5 h | 6 h |\n| Second job | 7 | 6 |\n\n- Do the *vocabulary deck* first\n- Then one listening session\n\n1. First\n2. Second <script>alert(1)</script>' }] });
    await page.click('.ch-sg >> nth=0'); await idle();
    ok('two requests were made (tool round trip)', reqs.length === 2, reqs.length);
    const h1 = reqs[0].headers;
    ok('headers: key, version, browser access, betas', h1['x-api-key'] === 'sk-ant-good' && h1['anthropic-version'] === '2026-10-21' && h1['anthropic-dangerous-direct-browser-access'] === 'true' && /server-side-fallback-2026-07-01/.test(h1['anthropic-beta']));
    const b1 = reqs[0].body;
    ok('body: model, adaptive thinking, effort, fallbacks, caching, stream', b1.model === 'claude-opus-5-5' && b1.thinking.type === 'adaptive' && b1.output_config.effort === 'medium' && b1.fallbacks === 'default' && b1.cache_control.type === 'ephemeral' && b1.stream === true && b1.tool_choice === undefined);
    ok('13 tools, all with eager input streaming', b1.tools.length === 13 && b1.tools.every(t => t.eager_input_streaming === true));
    ok('first user message carries the current time', /^Current local time: /.test(b1.messages[0].content[0].text));
    const m2 = reqs[1].body.messages;
    ok('assistant turn echoed back unchanged (thinking + signature + tool_use)', m2[1].role === 'assistant' && m2[1].content[0].type === 'thinking' && m2[1].content[0].signature === 'sig1' && m2[1].content[1].id === 'tu1' && JSON.stringify(m2[1].content[1].input) === '{}');
    const ov = JSON.parse(results(reqs[1])[0].content);
    ok('overview result holds the three goals with numbers', ov.goals.length === 3 && ov.goals[0].progress.percent >= 0 && ov.today === await day(0) && Array.isArray(ov.next_14_days_load_min), JSON.stringify(ov).slice(0, 300));
    ok('system prompt and earlier messages are identical between requests (cache + thinking stay valid)', JSON.stringify(reqs[0].body.system) === JSON.stringify(reqs[1].body.system) && JSON.stringify(reqs[0].body.tools) === JSON.stringify(reqs[1].body.tools) && JSON.stringify(reqs[0].body.messages[0]) === JSON.stringify(m2[0]));
    ok('answer rendered: table, lists, bold', await page.locator('.ch-md table tr').count() === 3 && await page.locator('.ch-md ul li').count() === 2 && await page.locator('.ch-md ol li').count() === 2 && await page.locator('.ch-md b').count() >= 1);
    ok('model text cannot inject HTML', await page.locator('.ch-md script').count() === 0);
    ok('thinking shown as a collapsed note, tool shown as a quiet line', await page.locator('.ch-think').count() === 1 && /Looked at all your goals/.test(await page.locator('.ch-tool').first().textContent()));
    ok('cost is counted', await page.evaluate(() => window.__gcChat.CH.chats[0].cost > 0));
    await shot('2-report');

    // 2. changes: preview card, approve, undo
    const tomorrow = await day(1);
    queue.push({ content: [{ type: 'text', text: 'I will move the vocabulary task and add two tasks.' }, { type: 'tool_use', id: 'tu2', name: 'update_tasks', input: { changes: [{ task_id: 't3', day: tomorrow }] } }, { type: 'tool_use', id: 'tu3', name: 'add_tasks', input: { goal_id: 'es', tasks: [{ title: 'Listening: news in slow Spanish', minutes: 30, day: tomorrow }, { title: 'Write 10 sentences with the subjunctive', minutes: 25, day: '' }] } }] });
    queue.push({ content: [{ type: 'text', text: 'Done. The vocabulary deck is now on tomorrow and you have two new tasks.' }] });
    await page.fill('#ch-text', 'move the vocab task to tomorrow and add 2 spanish tasks'); await page.keyboard.press('Enter');
    await page.waitForSelector('[data-act=ai-approve]');
    ok('nothing is changed before approval', await page.evaluate(async () => (await window.PluginAPI.getTasks()).find(t => t.id === 't3').dueDay) !== tomorrow);
    ok('preview names the task and the new tasks in plain words', /Vocabulary deck/.test(await page.locator('.ch-acts').textContent()) && /Add 2 tasks/.test(await page.locator('.ch-acts').textContent()));
    await shot('3-approve');
    await page.click('[data-act=ai-approve]'); await idle();
    const tk = await page.evaluate(async () => await window.PluginAPI.getTasks());
    ok('after approval the task moved and two tasks exist', tk.find(t => t.id === 't3').dueDay === tomorrow && tk.filter(t => /slow Spanish|subjunctive$/.test(t.title)).length === 2);
    const r4 = results(reqs[reqs.length - 1]);
    ok('both tool results went back in one message, without errors', r4.length === 2 && !r4[0].is_error && !r4[1].is_error && JSON.parse(r4[1].content).created === 2, JSON.stringify(r4));
    await page.click('[data-act=ai-undo]'); await page.waitForFunction(() => /undone/i.test(document.querySelector('.toast') ? document.querySelector('.toast').textContent : ''));
    ok('undo puts the task back', await page.evaluate(async () => (await window.PluginAPI.getTasks()).find(t => t.id === 't3').dueDay) !== tomorrow);
    await shot('4-done');

    // 3. decline: the change is not made and Claude is told
    queue.push({ content: [{ type: 'tool_use', id: 'tu4', name: 'create_goal', input: { title: 'Run a 10k', deadline: await day(90), measure: { type: 'hours', total: 40, weekly: 3 }, milestones: [{ title: 'Run 5k', date: await day(40) }], tasks: [{ title: 'Easy run 20 min', minutes: 20, day: tomorrow, milestone: 'Run 5k' }] } }] });
    queue.push({ content: [{ type: 'text', text: 'No problem, I did not create it. What would you like to change?' }] });
    const nProj = await page.evaluate(async () => (await window.PluginAPI.getAllProjects()).length);
    await page.fill('#ch-text', 'make a running goal'); await page.keyboard.press('Enter');
    await page.waitForSelector('[data-act=ai-decline]'); await page.click('[data-act=ai-decline]'); await idle();
    const r5 = results(last());
    ok('declined change is reported as not made, and no project was created', r5[0].is_error === true && /declined/.test(r5[0].content) && await page.evaluate(async () => (await window.PluginAPI.getAllProjects()).length) === nProj);
    ok('the undo is mentioned to Claude in the next message', /pressed Undo/.test(last().body.messages.filter(m => m.role === 'user').map(m => m.content.map(b => b.text || '').join(' ')).join(' ')));

    // 4. create a goal for real (approved)
    queue.push({ content: [{ type: 'tool_use', id: 'tu5', name: 'create_goal', input: { title: 'Run a 10k', why: 'Feel fit', deadline: await day(90), category: 'Health', priority: 'high', measure: { type: 'hours', total: 40, weekly: 3 }, milestones: [{ title: 'Run 5k', date: await day(40) }], tasks: [{ title: 'Easy run 20 min', minutes: 20, day: tomorrow, milestone: 'Run 5k' }, { title: 'Buy shoes', minutes: 30, day: '' }] } }] });
    queue.push({ content: [{ type: 'text', text: 'Created.' }] });
    await page.fill('#ch-text', 'ok create it'); await page.keyboard.press('Enter');
    await page.waitForSelector('[data-act=ai-approve]'); await page.click('[data-act=ai-approve]'); await idle();
    const cg = JSON.parse(results(last())[0].content);
    ok('goal created with milestone and two tasks', cg.ok && cg.tasks_created === 2 && cg.milestones.length === 1, JSON.stringify(cg));
    const saved = await page.evaluate(async id => JSON.parse(await window.PluginAPI.loadSyncedData('goal_' + id)), cg.goal_id);
    ok('goal details saved (deadline, hours target, priority, category)', saved.measure.type === 'hours' && saved.measure.total === 40 && saved.priority === 1 && saved.category === 'Health' && saved.milestones[0].title === 'Run 5k', JSON.stringify(saved));

    // 5. broken tool input is never run; Claude gets the raw text back
    queue.push({ content: [{ type: 'tool_use', id: 'tu6', name: 'update_tasks', raw: '{"changes":[{"task_id":"t1","done":tru' }, { type: 'tool_use', id: 'tu7', name: 'update_tasks', input: { changes: 'all' } }, { type: 'tool_use', id: 'tu8', name: 'get_goal', input: { goal_id: 'nope' } }] });
    queue.push({ content: [{ type: 'text', text: 'Sorry, let me try that again later.' }] });
    await page.fill('#ch-text', 'mark grammar done'); await page.keyboard.press('Enter'); await idle();
    const r6 = results(last());
    ok('invalid JSON, wrong type and unknown goal all come back as errors', r6.length === 3 && r6.every(x => x.is_error) && /INVALID_JSON/.test(r6[0].content) && /must be an array/.test(r6[1].content) && /No goal with id/.test(r6[2].content), JSON.stringify(r6));
    ok('the task was not touched', await page.evaluate(async () => (await window.PluginAPI.getTasks()).find(t => t.id === 't1').isDone) === false);

    // 6. other read tools return sensible data
    queue.push({ content: [{ type: 'tool_use', id: 'tu9', name: 'get_goal', input: { goal_id: 'es' } }, { type: 'tool_use', id: 'tu10', name: 'list_tasks', input: { status: 'open', from: await day(0), to: await day(7) } }, { type: 'tool_use', id: 'tu11', name: 'get_activity', input: { from: await day(-30), to: await day(0) } }] });
    queue.push({ content: [{ type: 'text', text: 'Here is the detail.' }] });
    await page.fill('#ch-text', 'details please'); await page.keyboard.press('Enter'); await idle();
    const r7 = results(last()).map(x => JSON.parse(x.content));
    ok('get_goal: tasks with ids and 8 weeks of history', r7[0].tasks.length >= 8 && r7[0].weekly_history.length === 8 && r7[0].measure.type === 'hours', JSON.stringify(r7[0]).slice(0, 200));
    ok('list_tasks: only open tasks inside the range', r7[1].count > 0 && r7[1].tasks.every(t => !t.done && t.day >= ov.today), JSON.stringify(r7[1]).slice(0, 200));
    ok('get_activity: days with tracked minutes and finished tasks', r7[2].active_days > 0 && r7[2].days.some(d => Object.keys(d.minutes_tracked).length) && r7[2].days.some(d => d.tasks_done.length), JSON.stringify(r7[2]).slice(0, 300));

    // 7. errors are explained, and an unsupported extra is dropped without bothering the user
    queue.push({ status: 401, message: 'invalid x-api-key' });
    await page.fill('#ch-text', 'hello'); await page.keyboard.press('Enter'); await idle();
    ok('401 shows a plain explanation', /did not accept the API key/.test(await page.locator('.ch-err').textContent()));
    queue.push({ status: 400, message: 'Unexpected value(s) for the `anthropic-beta` header' });
    queue.push({ content: [{ type: 'text', text: 'Hello again.' }] });
    await page.fill('#ch-text', 'hello'); await page.keyboard.press('Enter'); await idle();
    ok('beta refusal: retried without the extras and answered', last().headers['anthropic-beta'] === undefined && last().body.fallbacks === undefined && /Hello again/.test(await page.locator('.ch-thread').textContent()));
    const all = last().body.messages;
    ok('history is well formed: roles alternate and every tool call has its result', all.every((m, i) => i === 0 || m.role !== all[i - 1].role) && all.every((m, i) => m.role !== 'assistant' || m.content.filter(b => b.type === 'tool_use').every(u => all[i + 1] && all[i + 1].content.some(b => b.type === 'tool_result' && b.tool_use_id === u.id))));
    queue.push({ content: [{ type: 'text', text: 'x' }], stop_reason: 'refusal' });
    await page.fill('#ch-text', 'hm'); await page.keyboard.press('Enter'); await idle();
    ok('refusal is shown as a notice, not as an answer', /declined to answer/.test(await page.locator('.ch-err').textContent()));

    // 8. chats are kept, a new chat starts clean, other tabs still work
    await page.click('[data-tab=today]'); await page.click('[data-tab=goals]');
    ok('the new goal is on the Goals page', /Run a 10k/.test(await page.locator('#view').textContent()));
    await page.reload(); await page.waitForSelector('.tab.active'); await page.click('[data-tab=chat]');
    ok('chat survives a reload', await page.locator('.ch-it').count() === 1 && await page.locator('.ch-row.me').count() >= 6);
    await page.click('[data-act=ai-new]');
    ok('new chat shows the suggestions again', await page.locator('.ch-sg').count() === 6);
    // 9. typing with real keys is not taken by the page's keyboard shortcuts
    await page.click('#ch-text'); await page.keyboard.type('n g t ? / d 1 2 hello', { delay: 5 });
    ok('typed text stays in the box and the page did not move', await page.inputValue('#ch-text') === 'n g t ? / d 1 2 hello' && await page.locator('#ch-root').count() === 1 && await page.locator('.modal').count() === 0);
    ok('no script errors', errs.length === 0, errs.join(' | '));
    // 10. inside My Productivity (the app passes the page as ?tab= and hides the tab row)
    const hp = await ctx.newPage(); const herrs = []; hp.on('pageerror', e => herrs.push(e.message));
    await hp.route('http://plugin.test/host', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"><iframe src="/" style="border:0;width:100vw;height:100vh"></iframe></body>' }));
    await hp.route('http://plugin.test/', r => r.fulfill({ contentType: 'text/html', body: page0(dark) }));
    await hp.goto('http://plugin.test/host#/plugins/goals-calendar/index?tab=today');
    const fr = hp.frameLocator('iframe');
    await fr.locator('#ch-fab').click();
    await hp.waitForFunction(() => /tab=chat/.test(location.hash));
    ok('hosted: the chat button opens the chat and the app address follows', await fr.locator('#ch-root').count() === 1);
    await hp.evaluate(() => { history.pushState(null, '', '#/plugins/goals-calendar/index?tab=chat'); });
    await hp.waitForTimeout(700);
    if (shots) await hp.screenshot({ path: path.join(shots, 'chat-5-hosted' + (dark ? '-dark' : '-light') + '.png') });
    await hp.evaluate(() => { history.pushState(null, '', '#/plugins/goals-calendar/index?tab=today'); });
    await fr.locator('#ch-fab').waitFor({ state: 'visible' });
    ok('hosted: a sidebar click away from the chat works, no errors', await fr.locator('#ch-root').count() === 0 && herrs.length === 0, herrs.join(' | '));
    await hp.waitForTimeout(700);
    if (shots) await hp.screenshot({ path: path.join(shots, 'chat-6-today-fab' + (dark ? '-dark' : '-light') + '.png') });
    await hp.close();
    await ctx.close();
  }
  await browser.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
