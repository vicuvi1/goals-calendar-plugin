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
function sse(ans, model) {
  const ev = [], push = o => ev.push('event: ' + o.type + '\ndata: ' + JSON.stringify(o) + '\n\n');
  push({ type: 'message_start', message: { id: 'msg_test', type: 'message', role: 'assistant', model: model || 'claude-opus-5-5', content: [], usage: { input_tokens: 1200, cache_read_input_tokens: 4000, output_tokens: 1 } } });
  ans.content.forEach((b, i) => {
    const chunks = (s, n) => s.match(new RegExp('[\\s\\S]{1,' + n + '}', 'g')) || [''];
    if (b.type === 'text') { push({ type: 'content_block_start', index: i, content_block: { type: 'text', text: '' } }); chunks(b.text, 17).forEach(c => push({ type: 'content_block_delta', index: i, delta: { type: 'text_delta', text: c } })); }
    else if (b.type === 'thinking') { push({ type: 'content_block_start', index: i, content_block: { type: 'thinking', thinking: '', signature: '' } }); chunks(b.thinking, 11).forEach(c => push({ type: 'content_block_delta', index: i, delta: { type: 'thinking_delta', thinking: c } })); push({ type: 'content_block_delta', index: i, delta: { type: 'signature_delta', signature: b.signature } }); }
    else if (b.type === 'server_tool_use') { push({ type: 'content_block_start', index: i, content_block: { type: 'server_tool_use', id: b.id, name: b.name, input: {} } }); push({ type: 'content_block_delta', index: i, delta: { type: 'input_json_delta', partial_json: JSON.stringify(b.input) } }); }
    else if (b.type === 'web_search_tool_result') { push({ type: 'content_block_start', index: i, content_block: b }); }
    else if (b.type === 'cited') { push({ type: 'content_block_start', index: i, content_block: { type: 'text', text: '' } }); push({ type: 'content_block_delta', index: i, delta: { type: 'citations_delta', citation: b.citation } }); push({ type: 'content_block_delta', index: i, delta: { type: 'text_delta', text: b.text } }); }
    else if (b.type === 'tool_use') { push({ type: 'content_block_start', index: i, content_block: { type: 'tool_use', id: b.id, name: b.name, input: {} } }); chunks(b.raw !== undefined ? b.raw : JSON.stringify(b.input), 9).forEach(c => push({ type: 'content_block_delta', index: i, delta: { type: 'input_json_delta', partial_json: c } })); }
    push({ type: 'content_block_stop', index: i });
  });
  push({ type: 'message_delta', delta: { stop_reason: ans.stop_reason || (ans.content.some(b => b.type === 'tool_use') ? 'tool_use' : 'end_turn') }, usage: { output_tokens: 350 } });
  push({ type: 'message_stop' });
  return ev.join('');
}

// the same for services that speak the OpenAI format (OpenRouter, Gemini)
function osse(ans) {
  const ev = [], push = o => ev.push('data: ' + JSON.stringify(o) + '\n\n'), d = (delta, fin) => push({ id: 'gen', choices: [{ index: 0, delta, finish_reason: fin || null }] });
  if (ans.reasoning) { d({ role: 'assistant', reasoning: ans.reasoning.slice(0, 5), reasoning_details: [{ type: 'reasoning.text', text: ans.reasoning.slice(0, 5), index: 0, format: 'x' }] }); d({ reasoning: ans.reasoning.slice(5), reasoning_details: [{ type: 'reasoning.text', text: ans.reasoning.slice(5), signature: 'rsig', index: 0 }] }); }
  if (ans.text) (ans.text.match(/[\s\S]{1,13}/g) || []).forEach(c => d({ content: c }));
  (ans.calls || []).forEach((c, i) => {
    const args = JSON.stringify(c.input);
    if (ans.whole) d({ tool_calls: [Object.assign({ index: 0, id: c.id, type: 'function', function: { name: c.name, arguments: args } }, c.extra || {})] });
    else { d({ tool_calls: [{ index: i, id: c.id, type: 'function', function: { name: c.name, arguments: '' } }] }); (args.match(/[\s\S]{1,7}/g) || []).forEach(x => d({ tool_calls: [{ index: i, function: { arguments: x } }] })); }
  });
  d({}, (ans.calls || []).length ? 'tool_calls' : 'stop');
  push({ id: 'gen', choices: [], usage: Object.assign({ prompt_tokens: 3000, completion_tokens: 200 }, ans.cost != null ? { cost: ans.cost } : {}) });
  ev.push('data: [DONE]\n\n');
  return ev.join('');
}

(async () => {
  const browser = await chromium.launch();
  let fails = 0;
  const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra && !cond ? ' -> ' + extra : '')); };
  for (const dark of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: +process.env.VW || 1360, height: +process.env.VH || 860 }, deviceScaleFactor: +process.env.SCALE || 1 });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    const queue = [], reqs = [];
    // a pretend speech service for voice typing
    await page.addInitScript(() => { window.webkitSpeechRecognition = class { start() { setTimeout(() => { this.onresult && this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'plan my exams' }], { isFinal: true })] }); setTimeout(() => this.onend && this.onend(), 30); }, 60); } stop() { setTimeout(() => this.onend && this.onend(), 10); } }; window.SpeechRecognition = window.webkitSpeechRecognition; });
    await page.route('http://plugin.test/', r => r.fulfill({ contentType: 'text/html', body: page0(dark) }));
    await page.route('https://api.anthropic.com/**', async r => {
      const rq = r.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (rq.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (rq.url().indexOf('/v1/models') > 0) return r.fulfill({ status: rq.headers()['x-api-key'] === 'sk-ant-good' ? 200 : 401, headers: cors, contentType: 'application/json', body: '{"data":[],"error":{"message":"invalid x-api-key"}}' });
      const body = JSON.parse(rq.postData()); reqs.push({ body, headers: rq.headers() });
      const ans = queue.shift();
      if (!ans) return r.fulfill({ status: 500, headers: cors, contentType: 'application/json', body: '{"error":{"message":"test queue empty"}}' });
      if (ans.status) return r.fulfill({ status: ans.status, headers: cors, contentType: 'application/json', body: JSON.stringify({ error: { message: ans.message } }) });
      return r.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'text/event-stream' }, cors), body: sse(ans, body.model) });
    });
    const oq = [], oreqs = [];
    const other = async r => {
      const rq = r.request(), u = rq.url(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, good = /^Bearer (sk-or-good|AIza-good)$/.test(rq.headers().authorization || '');
      if (rq.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      const json = (st, o) => r.fulfill({ status: st, headers: cors, contentType: 'application/json', body: JSON.stringify(o) });
      if (/\/key$/.test(u)) return json(good ? 200 : 401, { data: { limit: 10, limit_remaining: 7.25, usage: 2.75, usage_monthly: 1.5, limit_reset: 'monthly' } });
      if (/openrouter\.ai\/api\/v1\/models$/.test(u)) return json(200, { data: [
        { id: 'acme/big-pro', name: 'Acme: Big Pro', description: 'A large model for hard planning.', pricing: { prompt: '0.000003', completion: '0.000015' }, supported_parameters: ['tools', 'reasoning'] },
        { id: 'acme/small-flash', name: 'Acme: Small Flash', description: 'Fast and cheap.', pricing: { prompt: '0', completion: '0' }, supported_parameters: ['tools'] },
        { id: 'acme/big-pro:batch', name: 'Acme: Big Pro (batch)', pricing: { prompt: '0.000001', completion: '0.000005' }, supported_parameters: ['tools'] },
        { id: 'acme/no-tools', name: 'Acme: No Tools', pricing: { prompt: '0.000001', completion: '0.000001' }, supported_parameters: ['temperature'] }] });
      if (/googleapis\.com\/v1beta\/openai\/models$/.test(u)) return good ? json(200, { object: 'list', data: [{ id: 'models/gemini-9-pro', object: 'model' }, { id: 'models/gemini-embedding-1', object: 'model' }, { id: 'models/veo-3', object: 'model' }] }) : json(400, [{ error: { code: 400, message: 'Please pass a valid API key' } }]);
      if (/\/chat\/completions$/.test(u)) {
        oreqs.push({ url: u, body: JSON.parse(rq.postData()), headers: rq.headers() });
        const ans = oq.shift(); if (!ans) return json(500, { error: { message: 'test queue empty' } });
        if (ans.status) return json(ans.status, { error: { message: ans.message } });
        return r.fulfill({ status: 200, headers: Object.assign({ 'content-type': 'text/event-stream' }, cors), body: osse(ans) });
      }
      return json(404, {});
    };
    await page.route('https://openrouter.ai/**', other);
    await page.route('https://generativelanguage.googleapis.com/**', other);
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
    await page.evaluate(() => { window.__gcChat.CH.cfg.askOver = 0; });

    // 1. a question: Claude reads the overview, then answers with a report
    queue.push({ content: [{ type: 'thinking', thinking: 'The user asks how the week is going. I should look at the goals first.', signature: 'sig1' }, { type: 'tool_use', id: 'tu1', name: 'get_overview', input: {} }] });
    queue.push({ content: [{ type: 'thinking', thinking: 'Now I can write the report.', signature: 'sig1b' }, { type: 'text', text: '## This week\n\nYou are **behind on Spanish** but fine on the rest.\n\n| Goal | Done | Target |\n|---|---|---|\n| Spanish | 1.5 h | 6 h |\n| Second job | 7 | 6 |\n\n- Do the *vocabulary deck* first\n- Then one listening session\n\n1. First\n2. Second <script>alert(1)</script>' }] });
    await page.click('.ch-sg >> nth=0'); await idle();
    ok('two requests were made (tool round trip)', reqs.length === 2, reqs.length);
    const h1 = reqs[0].headers;
    ok('headers: key, version, browser access, betas', h1['x-api-key'] === 'sk-ant-good' && h1['anthropic-version'] === '2026-10-21' && h1['anthropic-dangerous-direct-browser-access'] === 'true' && /server-side-fallback-2026-07-01/.test(h1['anthropic-beta']));
    const b1 = reqs[0].body;
    ok('body: model, adaptive thinking, effort, fallbacks, caching, stream', b1.model === 'claude-opus-5-5' && b1.thinking.type === 'adaptive' && b1.output_config.effort === 'medium' && b1.fallbacks === 'default' && b1.cache_control.type === 'ephemeral' && b1.stream === true && b1.tool_choice === undefined);
    ok('29 tools with eager input streaming, plus web search', b1.tools.length === 30 && b1.tools.filter(t => t.type !== 'web_search_20250305').every(t => t.eager_input_streaming === true) && b1.tools.some(t => t.type === 'web_search_20250305' && t.max_uses === 3));
    ok('first user message carries the current time', /^Current local time: /.test(b1.messages[0].content[0].text));
    const m2 = reqs[1].body.messages;
    ok('assistant turn echoed back unchanged (thinking + signature + tool_use)', m2[1].role === 'assistant' && m2[1].content[0].type === 'thinking' && m2[1].content[0].signature === 'sig1' && m2[1].content[1].id === 'tu1' && JSON.stringify(m2[1].content[1].input) === '{}');
    const ov = JSON.parse(results(reqs[1])[0].content);
    ok('overview result holds the three goals with numbers', ov.goals.length === 3 && ov.goals[0].progress.percent >= 0 && ov.today === await day(0) && Array.isArray(ov.next_14_days_load_min), JSON.stringify(ov).slice(0, 300));
    ok('system prompt and earlier messages are identical between requests (cache + thinking stay valid)', JSON.stringify(reqs[0].body.system) === JSON.stringify(reqs[1].body.system) && JSON.stringify(reqs[0].body.tools) === JSON.stringify(reqs[1].body.tools) && JSON.stringify(reqs[0].body.messages[0]) === JSON.stringify(m2[0]));
    ok('answer rendered: table, lists, bold', await page.locator('.ch-md table tr').count() === 3 && await page.locator('.ch-md ul li').count() === 2 && await page.locator('.ch-md ol li').count() === 2 && await page.locator('.ch-md b').count() >= 1);
    ok('model text cannot inject HTML', await page.locator('.ch-md script').count() === 0);
    ok('thinking of both steps is in one fold at the top', await page.locator('.ch-think').count() === 1 && /look at the goals first[\s\S]*write the report/.test(await page.locator('.ch-think').textContent()));
    ok('thinking shown as a collapsed note, tool shown as a quiet line', await page.locator('.ch-think').count() === 1 && /Looked at all your goals/.test(await page.locator('.ch-tool').first().textContent()));
    ok('the step lines use the full width (not squeezed to a button)', (await page.locator('.ch-thread .ch-tool').first().boundingBox()).width > 150 && (await page.locator('.ch-thread .ch-tool').first().boundingBox()).height < 30);
    ok('cost is counted', await page.evaluate(() => window.__gcChat.CH.chats[0].cost > 0));
    const meta1 = await page.locator('.ch-meta').textContent();
    ok('under the answer: time, tokens and cost of that answer', await page.locator('.ch-meta').count() === 1 && /\d s/.test(meta1) && /11,100 tokens/.test(meta1) && /10,400 read/.test(meta1) && /700 written/.test(meta1) && /\$0\.0\d+/.test(meta1) && /Auto → Opus 5\.5 \(planning or a report\) · 2 steps/.test(meta1), meta1);
    ok('the message sent to the API carries only role and content', reqs[1].body.messages.every(m => Object.keys(m).sort().join() === 'content,role'));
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
    await page.click('[data-act=ai-new]:visible');
    ok('new chat shows the suggestions again', await page.locator('.ch-sg').count() === 6);
    // 8b. 2.36.0: model picker, planning tools, questions with buttons, more changes
    await page.evaluate(() => { window.__gcChat.CH.cfg.lean = false; });
    ok('Auto is the default and the button says so', /Auto · picks the model/.test(await page.locator('#ch-pick').textContent()));
    const R = await page.evaluate(() => { const r = window.__gcChat.autoRoute; return [r('Help me set up a new goal', null).model, r('add a task: buy milk', null).model, r('Plan my day for today', null).model, r('Write my weekly report', null).model, r('vreau un obiectiv nou pentru examen', null).model, r('yes, do it', { autoLast: 'claude-fable-5-2' }).model, r('mark it done', null).effort, r('Help me set up a new goal', null).effort]; });
    ok('Auto rules: new goal Fable, small change Haiku, today Sonnet, report Opus, Romanian works, a short reply stays, efforts follow', JSON.stringify(R) === JSON.stringify(['claude-fable-5-2', 'claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5', 'claude-fable-5-2', 'claude-fable-5-2', 'low', 'high']), JSON.stringify(R));
    queue.push({ content: [{ type: 'text', text: 'Let us plan it.' }] });
    await page.fill('#ch-text', 'Help me set up a new goal: run a marathon'); await page.keyboard.press('Enter'); await idle();
    ok('Auto sends a new goal to Fable 5.2 with Deep thinking, and the line under the answer says so', last().body.model === 'claude-fable-5-2' && last().body.output_config.effort === 'high' && /Auto → Fable 5\.2 \(a new goal or a big plan\)/.test(await page.locator('.ch-meta').last().textContent()));
    queue.push({ content: [{ type: 'text', text: 'Ok.' }] });
    await page.fill('#ch-text', 'yes'); await page.keyboard.press('Enter'); await idle();
    ok('a short reply stays on Fable, and Opus thinking from before is left out of the request', last().body.model === 'claude-fable-5-2' && !last().body.messages.some(m => m.role === 'assistant' && m.content.some(b => b.type === 'thinking' && b.signature === 'sig1')));
    await page.click('#ch-pick');
    ok('picker: Auto card first and selected; thinking depth is left to Auto', await page.locator('.ch-mod').first().getAttribute('data-m') === 'auto' && await page.locator('.ch-mod.on[data-m=auto]').count() === 1 && await page.locator('.ch-eff').count() === 0);
    await shot('12-auto');
    await page.click('.ch-mod[data-m=claude-opus-5-5]');
    ok('choosing a model by hand brings the thinking buttons back', await page.locator('.ch-eff').count() === 3);
    await page.click('.modal [data-x]');
    ok('the model button under the box shows the model', /Opus 5\.5 · Balanced/.test(await page.locator('#ch-pick').textContent()));
    await page.click('#ch-pick');
    ok('picker: Auto plus four models, each says what to use it for', await page.locator('.ch-mod').count() === 5 && await page.locator('.ch-mod >> text=Use it for:').count() === 4 && await page.locator('.ch-eff').count() === 3 && /A new big goal/.test(await page.locator('.ch-guide').textContent()));
    await shot('7-models');
    await page.click('.ch-mod[data-m=claude-haiku-5-5]'); await page.click('.ch-eff[data-e=low]');
    ok('picker: the choice is marked and kept', await page.locator('.ch-mod.on[data-m=claude-haiku-5-5]').count() === 1 && await page.evaluate(() => JSON.parse(localStorage.getItem('gc_ai_cfg')).model === 'claude-haiku-5-5'));
    await page.click('.modal [data-x]');
    queue.push({ content: [{ type: 'thinking', thinking: 'quick', signature: 'sigH' }, { type: 'text', text: 'Hi.' }] });
    await page.fill('#ch-text', 'hi'); await page.keyboard.press('Enter'); await idle();
    ok('Haiku: right model and effort, no server fallback asked for', last().body.model === 'claude-haiku-5-5' && last().body.output_config.effort === 'low' && last().body.fallbacks === undefined && !!last().body.thinking.block_binding);
    ok('Haiku answer is priced with Haiku prices', await page.evaluate(() => { const C = window.__gcChat, m = C.CH.chats[0].messages; const x = m[m.length - 1].meta; return x.model === 'claude-haiku-5-5' && x.usd > 0 && x.usd < 0.001; }));
    await page.click('#ch-pick'); await page.click('.ch-mod[data-m=claude-opus-5-5]'); await page.click('.ch-eff[data-e=medium]'); await page.click('.modal [data-x]');
    const d0 = await day(0), d13 = await day(13), d30 = await day(-30);
    queue.push({ content: [
      { type: 'tool_use', id: 'n1', name: 'get_calendar', input: { from: d0, to: d13 } },
      { type: 'tool_use', id: 'n2', name: 'check_goal_feasibility', input: { goal_id: 'es' } },
      { type: 'tool_use', id: 'n3', name: 'propose_schedule', input: { goal_id: 'es', include_scheduled: true, fill_percent: 80 } },
      { type: 'tool_use', id: 'n4', name: 'search_tasks', input: { query: 'VOCABULARY' } },
      { type: 'tool_use', id: 'n5', name: 'get_time_stats', input: { from: d30, to: d0 } },
      { type: 'tool_use', id: 'n6', name: 'remember', input: { note: 'Prefers to study in the morning' } },
      { type: 'tool_use', id: 'n7', name: 'get_task', input: { task_id: 't3' } },
    ] });
    queue.push({ content: [{ type: 'tool_use', id: 'n8', name: 'ask_user', input: { question: 'Which week should I plan?', options: ['This week', 'Next week'] } }] });
    queue.push({ content: [{ type: 'text', text: 'Fine, next week it is.' }] });
    await page.fill('#ch-text', 'plan my week'); await page.keyboard.press('Enter');
    await page.waitForSelector('.ch-q-b');
    const rq1 = reqs[reqs.length - 1], rr = results(rq1), J = k => JSON.parse(rr[k].content);
    ok('switching back to Opus: fallback asked again, the other model\'s thinking is left out', rq1.body.model === 'claude-opus-5-5' && rq1.body.fallbacks === 'default' && !rq1.body.messages.some(m => m.role === 'assistant' && m.content.some(b => b.signature === 'sigH')));
    ok('seven planning tools answered without errors', rr.length === 7 && rr.every(r => !r.is_error), JSON.stringify(rr.filter(r => r.is_error)));
    ok('calendar: 14 days with limit, planned and free minutes', J(0).days.length === 14 && J(0).days.every(x => x.limit_min >= 0 && x.free_min >= 0 && Array.isArray(x.tasks)) && J(0).total_free_min > 0);
    ok('feasibility: capacity, work needed and a verdict', J(1).capacity_min > 0 && typeof J(1).verdict === 'string' && J(1).work_needed_min != null, JSON.stringify(J(1)));
    ok('schedule proposal: every task gets a day from today on, nothing is changed', J(2).placements.length > 0 && J(2).placements.every(x => x.day >= d0 && x.task_id) && /Nothing was changed/.test(J(2).note), JSON.stringify(J(2)).slice(0, 300));
    ok('proposal respects the 80% fill', J(2).days_after.every(x => x.planned_min <= x.limit_min * 0.8 + 1 || J(2).did_not_fit > 0), JSON.stringify(J(2).days_after));
    ok('search ignores upper and lower case', J(3).count >= 1 && /ocabulary/.test(J(3).tasks[0].title));
    ok('time stats: by goal and by weekday', Array.isArray(J(4).minutes_by_goal) && J(4).by_weekday.length === 7);
    ok('a remembered fact is stored on this computer and comes back in the overview', J(5).ok && await page.evaluate(() => window.__gcChat.toolOverview().things_to_remember_about_the_user[0] === 'Prefers to study in the morning'));
    ok('question card with two buttons; the send button is not a stop button', await page.locator('.ch-q-b').count() === 2 && await page.locator('#ch-send').getAttribute('aria-label') === 'Send');
    await shot('8-question');
    await page.click('.ch-q-b >> nth=1'); await idle();
    ok('the clicked answer goes back to Claude and is shown', JSON.parse(results(last())[0].content).answer === 'Next week' && /Next week/.test(await page.locator('.ch-q-a').textContent()));
    await shot('9-planning');
    // a typed answer works too
    queue.push({ content: [{ type: 'tool_use', id: 'n9', name: 'ask_user', input: { question: 'Morning or evening?', options: ['Morning', 'Evening'] } }] });
    queue.push({ content: [{ type: 'text', text: 'Ok.' }] });
    await page.fill('#ch-text', 'again'); await page.keyboard.press('Enter'); await page.waitForSelector('.ch-q-b');
    await page.fill('#ch-text', 'at lunch'); await page.keyboard.press('Enter'); await idle();
    ok('a typed answer to a question goes back as the answer', JSON.parse(results(last())[0].content).answer === 'at lunch');
    // leaving while a question waits: New chat works, the question turn just ends
    queue.push({ content: [{ type: 'tool_use', id: 'n9b', name: 'ask_user', input: { question: 'Which day?', options: ['Mon', 'Tue'] } }] });
    const nc0 = await page.evaluate(() => window.__gcChat.CH.chats.length), prevId = await page.evaluate(() => window.__gcChat.CH.curId);
    await page.fill('#ch-text', 'plan a day'); await page.keyboard.press('Enter'); await page.waitForSelector('.ch-q-b');
    await page.click('[data-act=ai-new]:visible'); await page.waitForTimeout(400);
    ok('New chat works while a question waits (no "wait" message)', await page.evaluate(() => !window.__gcChat.CH.busy && !window.__gcChat.CH.pending) && await page.evaluate(() => window.__gcChat.CH.chats.length) === nc0 + 1 && await page.locator('.ch-sg').count() > 0);
    if (await page.locator('#ch-side').isHidden()) await page.click('[data-act=ai-side]:visible');
    await page.click('.ch-it[data-id="' + prevId + '"]'); await page.waitForTimeout(200);
    ok('the old chat opens again, the question is marked not answered', await page.evaluate(id => window.__gcChat.CH.curId === id, prevId) && /Not answered/.test(await page.locator('.ch-q').last().textContent()));

    // 2.39.0: a guided start and the question form
    const keepModel = await page.evaluate(() => window.__gcChat.CH.cfg.model);
    await page.evaluate(() => { window.__gcChat.CH.cfg.model = 'auto'; });
    await page.click('[data-act=ai-new]:visible'); await page.waitForSelector('.ch-sg[data-f=goal]');
    queue.push({ content: [{ type: 'tool_use', id: 'f1', name: 'ask_questions', input: { questions: [
      { header: 'Goal', question: 'What do you want to reach?', options: [{ label: 'Pass an exam', description: 'A test with a date' }, { label: 'Learn a skill', description: 'Like a language' }] },
      { header: 'Days', question: 'Which days suit you?', multi: true, options: [{ label: 'Mon' }, { label: 'Wed' }, { label: 'Sat' }] } ] } }] });
    queue.push({ content: [{ type: 'text', text: 'Great, here is the plan.' }] });
    await page.click('.ch-sg[data-f=goal]'); await page.waitForSelector('.ch-fo');
    const gq = last().body;
    ok('guided start: the steps go along hidden, Fable is used, the bubble shows only the short ask', /Guided start: build a new goal/.test(gq.messages[gq.messages.length - 1].content[0].text) && gq.model === 'claude-fable-5-2' && (await page.locator('.ch-bub').last().textContent()) === 'Help me build a new goal');
    ok('form: steps on top, first question with described answers', await page.locator('.ch-fstep').count() === 2 && /What do you want/.test(await page.locator('.ch-form .ch-q-t').textContent()) && /A test with a date/.test(await page.locator('.ch-fo').first().textContent()));
    await page.click('.ch-fo >> nth=0'); await page.waitForTimeout(100);
    ok('one click answers and moves to the next question', /Which days/.test(await page.locator('.ch-form .ch-q-t').textContent()) && await page.locator('.ch-fopts[role=group]').count() === 1);
    await page.click('[data-act=ai-fo-back]'); await page.waitForTimeout(100);
    ok('Back shows the first question with its answer marked', await page.locator('.ch-fo.on').count() === 1 && /Pass an exam/.test(await page.locator('.ch-fo.on').textContent()));
    await page.click('.ch-fo >> nth=0'); await page.waitForTimeout(100);
    await page.click('.ch-fo >> nth=0'); await page.click('.ch-fo >> nth=2'); await page.fill('#ch-fo-in', 'evenings only');
    await shot('13-form');
    await page.click('[data-act=ai-fo-next]'); await idle();
    const fa = JSON.parse(results(last())[0].content).answers;
    ok('answers go back to the AI together', fa.length === 2 && fa[0].answer === 'Pass an exam' && fa[1].answer === 'Mon, Sat, evenings only', JSON.stringify(fa));
    ok('answered form shows a short summary', await page.locator('.ch-fa').count() === 2 && /Mon, Sat, evenings only/.test(await page.locator('.ch-form.done').textContent()));
    ok('guided buttons sit above the message box once a chat has started', await page.locator('#ch-flows [data-act=ai-flow]').count() === 7 + (await page.evaluate(() => window.__gcChat.reviewDue()) ? 1 : 0));
    await shot('14-form-done');
    // 2.41.0: the coach ends with next steps as buttons
    queue.push({ content: [{ type: 'text', text: 'Spanish is fine. By the way, math is behind.\n\n→ Plan the next step for Spanish\n→ **Help me catch up on math**\n→ Not now' }] });
    await page.fill('#ch-text', 'how is spanish'); await page.keyboard.press('Enter'); await idle();
    ok('next steps at the end of an answer become buttons, and leave the text', await page.locator('.ch-nx').count() === 3 && (await page.locator('.ch-nx').nth(1).textContent()).trim() === 'Help me catch up on math' && !/→/.test(await page.locator('.ch-md').last().textContent()));
    await shot('15-next');
    queue.push({ content: [{ type: 'text', text: 'Here is the math plan.' }] });
    await page.click('.ch-nx >> nth=1'); await idle();
    ok('a click sends it as your message; old buttons go away', /Help me catch up on math/.test(await page.locator('.ch-bub').last().textContent()) && await page.locator('.ch-nx').count() === 0);
    ok('the coach is told to be proactive and to change only when asked', /Be a proactive coach/.test(last().body.system[0].text || JSON.stringify(last().body.system)) && /Change things only when the user asked/.test(JSON.stringify(last().body.system)));
    // evening: the check-in card on the start screen (look only)
    if (shots) {
      const evBack = await page.evaluate(() => window.__gcChat.CH.curId);
      await page.evaluate(() => { window.__realHours = Date.prototype.getHours; Date.prototype.getHours = function () { return 19; }; });
      await page.click('[data-act=ai-new]:visible'); await page.waitForSelector('.ch-ci'); await shot('17-evening');
      await page.evaluate(() => { Date.prototype.getHours = window.__realHours; });
      if (await page.locator('#ch-side').isHidden()) await page.click('[data-act=ai-side]:visible');
      await page.click('.ch-it[data-id="' + evBack + '"]'); await page.waitForTimeout(200);
    }
    // 2.42.0: planner snapshot, try again, jump to the newest message
    {
      const firstUser = c => c.messages.find(m => m.role === 'user');
      const cj = await page.evaluate(() => window.__gcChat.CH.chats.find(c => c.id === window.__gcChat.CH.curId));
      const snapTxt = firstUser(cj).content[0].text;
      ok('the first message of a chat carries a planner snapshot with goals and today', /Planner snapshot/.test(snapTxt) && /Goal "/.test(snapTxt) && /Today: planned/.test(snapTxt), snapTxt.slice(0, 200));
      const nSnap = cj.messages.filter(m => m.role === 'user' && m.content.some(b => b.type === 'text' && /Planner snapshot/.test(b.text))).length;
      ok('only once per chat and day', nSnap === 1, nSnap);
      queue.push({ content: [{ type: 'text', text: 'Second try answer.' }] });
      const nReq = reqs.length, nMsg = cj.messages.length;
      await page.click('[data-act=ai-retry]'); await idle();
      const cj2 = await page.evaluate(() => window.__gcChat.CH.chats.find(c => c.id === window.__gcChat.CH.curId));
      ok('Try again writes the last answer again, without a new message from you', reqs.length === nReq + 1 && cj2.messages.length === nMsg && /Second try answer/.test(await page.locator('.ch-md').last().textContent()) && last().body.messages[last().body.messages.length - 1].role === 'user');
      ok('only the last answer has Try again', await page.locator('.ch-retry').count() === 1);
      await page.evaluate(() => { const b = document.getElementById('ch-msgs'); b.scrollTop = 0; b.dispatchEvent(new Event('scroll')); });
      const longChat = await page.evaluate(() => { const b = document.getElementById('ch-msgs'); return b.scrollHeight - b.clientHeight > 240; });
      await shot('16-down');
      if (longChat) { ok('scrolled up: a button jumps to the newest message', await page.locator('#ch-down').isVisible()); await page.click('#ch-down'); await page.waitForTimeout(700); ok('the button goes away at the bottom', await page.locator('#ch-down').isHidden()); }
    }
    // 2.43.0: web search with sources, live goal cards, @ picker, long chats, search and rename
    {
      const gid = await page.evaluate(() => window.__gcChat.behindList()[0].p.id);
      queue.push({ content: [
        { type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: { query: 'best way to learn spanish fast' } },
        { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_1', content: [{ type: 'web_search_result', url: 'https://example.org/spanish', title: 'Learn Spanish', encrypted_content: 'x' }] },
        { type: 'cited', text: 'Short daily practice works best.', citation: { type: 'web_search_result_location', url: 'https://example.org/spanish', title: 'Learn Spanish', cited_text: 'daily', encrypted_index: 'y' } },
        { type: 'text', text: '\n\n[[goal:' + gid + ']]\n\nThat goal needs a push.' }] });
      await page.fill('#ch-text', 'tips for spanish?'); await page.keyboard.press('Enter'); await idle();
      await shot('17-web');
      ok('web search shows as a quiet line with the query', /Searched the web: “best way to learn spanish fast”/.test(await page.locator('.ch-thread').textContent()));
      ok('sources are listed as links under the answer', await page.locator('.ch-src a[href="https://example.org/spanish"]').count() === 1);
      ok('[[goal:ID]] becomes a live goal card with a progress bar', await page.locator('.ch-gc').count() === 1 && await page.locator('.ch-gc .ch-gc-bar i').count() === 1 && !/\[\[goal/.test(await page.locator('.ch-thread').textContent()));
      queue.push({ content: [{ type: 'text', text: 'Ok.' }] });
      await page.fill('#ch-text', 'more'); await page.keyboard.press('Enter'); await idle();
      const back = last().body.messages.find(m => m.role === 'assistant' && m.content.some(b => b.type === 'server_tool_use'));
      ok('the search goes back to Claude unchanged (search, results, cited text)', !!back && back.content.some(b => b.type === 'web_search_tool_result') && back.content.some(b => b.type === 'text' && Array.isArray(b.citations)));
      // @ picker
      await page.click('#ch-text'); await page.fill('#ch-text', ''); await page.keyboard.type('help with @');
      await page.waitForSelector('#ch-at:not([hidden])');
      const nAt = await page.locator('.ch-at-i').count();
      await page.keyboard.press('Enter');
      const tv = await page.inputValue('#ch-text');
      ok('typing @ lists goals; Enter puts the goal name in', nAt >= 2 && /^help with @.+ $/.test(tv) && await page.locator('#ch-at').isHidden(), tv + ' n=' + nAt + ' hidden=' + await page.locator('#ch-at').isHidden());
      await page.fill('#ch-text', '');
      // rename
      await page.click('button.ch-title'); await page.fill('.ch-title-in', 'My Spanish chat'); await page.keyboard.press('Enter');
      ok('a chat can be renamed from its title', (await page.locator('.ch-title').textContent()).trim() === 'My Spanish chat' && await page.evaluate(() => window.__gcChat.CH.chats.find(c => c.id === window.__gcChat.CH.curId).title === 'My Spanish chat'));
      // search
      await page.evaluate(() => { const C = window.__gcChat.CH; for (let k = 0; k < 4; k++) C.chats.push({ id: 'pad' + k, title: 'Other chat ' + k, messages: [{ role: 'user', content: [{ type: 'text', text: 'x' }] }], updated: Date.now() - 1e6 }); });
      await page.click('[data-act=ai-side]:visible'); if ((+process.env.VW || 1360) > 800) await page.click('[data-act=ai-side]:visible');
      await page.fill('#ch-find', 'spanish chat');
      ok('searching the list shows only matching chats', await page.locator('.ch-it:visible').count() === 1);
      await page.fill('#ch-find', '');
      if ((+process.env.VW || 1360) <= 800) await page.locator('.ch-scrim').dispatchEvent('click');
      // long chat
      await page.evaluate(() => { const c = window.__gcChat.CH.chats.find(x => x.id === window.__gcChat.CH.curId); while (c.messages.length < 46) c.messages.push({ role: 'user', content: [{ type: 'text', text: 'pad' }] }, { role: 'assistant', content: [{ type: 'text', text: 'pad answer' }] }); window.__gcChat.CH.curId = c.id; });
      await page.click('[data-act=ai-side]:visible'); if ((+process.env.VW || 1360) > 800) await page.click('[data-act=ai-side]:visible'); else await page.locator('.ch-scrim').dispatchEvent('click');
      await page.waitForSelector('.ch-long');
      await shot('18-long');
      await page.click('[data-act=ai-carry]'); await page.waitForTimeout(150);
      ok('Continue in a new chat: a fresh chat that says it continues the old one', /continues “My Spanish chat”/.test(await page.locator('.ch-empty').textContent()));
      queue.push({ content: [{ type: 'text', text: 'Going on.' }] });
      await page.fill('#ch-text', 'next?'); await page.keyboard.press('Enter'); await idle();
            ok('the new chat carries a short summary of the old one', /continues an earlier one \("My Spanish chat"\)/.test(last().body.messages[0].content[0].text) && /\nUser: .+\n/.test(last().body.messages[0].content[0].text) && /\(…\)/.test(last().body.messages[0].content[0].text));
    }
    // 2.45.0: attach files, edit the last message, voice typing, forget one memory
    {
      await page.click('[data-act=ai-new]:visible').catch(async () => { await page.click('[data-act=ai-side]:visible'); await page.click('[data-act=ai-new]:visible'); });
      if ((+process.env.VW || 1360) <= 800 && await page.locator('.ch-scrim').isVisible()) await page.locator('.ch-scrim').dispatchEvent('click');
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
      await page.setInputFiles('#ch-file', [{ name: 'timetable.png', mimeType: 'image/png', buffer: png }, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Maths exam on Jan 20') }, { name: 'syllabus.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') }]);
      await page.waitForSelector('#ch-att .ch-chip');
      ok('picked files show as chips above the message box', await page.locator('#ch-att .ch-chip').count() === 3 && await page.locator('#ch-att .ch-chip img').count() === 1);
      await page.click('#ch-att [data-act=ai-att-x] >> nth=2');
      ok('a chip can be removed', await page.locator('#ch-att .ch-chip').count() === 2);
      await page.setInputFiles('#ch-file', [{ name: 'syllabus.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') }]);
      await shot('19-attach');
      queue.push({ content: [{ type: 'text', text: 'I see a timetable and your notes: the maths exam is on Jan 20.' }] });
      await page.click('#ch-send'); await idle();
      const um = last().body.messages[last().body.messages.length - 1], kinds = um.content.map(b => b.type).join(',');
      ok('sending with only files works: picture, text, PDF and a short note go to Claude', /image/.test(kinds) && /document/.test(kinds) && um.content.some(b => b.type === 'image' && b.source.data && b.source.media_type === 'image/png') && um.content.some(b => b.type === 'document' && b.source.data && b.title === 'syllabus.pdf') && um.content.some(b => b.type === 'text' && /^File "notes.txt":\nMaths exam on Jan 20/.test(b.text)) && um.content[um.content.length - 1].text === 'Have a look at these files.', kinds);
      ok('nothing extra is sent to the API (no file names or pictures for the screen)', !JSON.stringify(last().body.messages).includes('"att"') && !JSON.stringify(last().body.messages).includes('thumb'));
      ok('your message shows the picture and the file names', await page.locator('.ch-row.me .ch-mfiles img').count() === 1 && await page.locator('.ch-row.me .ch-mfiles .ch-chip').count() === 2);
      ok('the chat is named after the file', (await page.locator('.ch-title').textContent()).trim() === 'timetable.png');
      const saved = await page.evaluate(() => localStorage.getItem('gc_ai_chats'));
      ok('the files themselves are not saved in the chat list (only names and a small picture)', !saved.includes('JVBERi0xLjQgdGVzdA') && saved.includes('timetable.png'));
      await shot('20-attached');
      // edit the last message
      queue.push({ content: [{ type: 'text', text: 'Got it.' }] });
      await page.fill('#ch-text', 'Plan the exam for me'); await page.keyboard.press('Enter'); await idle();
      const n0 = await page.evaluate(() => window.__gcChat.CH.chats.find(c => c.id === window.__gcChat.CH.curId).messages.length);
      ok('only your last message has the Edit button', await page.locator('.ch-edit').count() === 1);
      await page.click('.ch-edit', { force: true });
      const n1 = await page.evaluate(() => window.__gcChat.CH.chats.find(c => c.id === window.__gcChat.CH.curId).messages.length);
      ok('Edit puts the message back in the box and takes away it and its answer', await page.inputValue('#ch-text') === 'Plan the exam for me' && n1 === n0 - 2 && !(await page.locator('.ch-thread').textContent()).includes('Got it.'));
      queue.push({ content: [{ type: 'text', text: 'Here is a plan for the week.' }] });
      await page.fill('#ch-text', 'Plan the exam week for me'); await page.keyboard.press('Enter'); await idle();
      const lt = last().body.messages[last().body.messages.length - 1].content.filter(b => b.type === 'text').pop().text;
      ok('the edited message is sent in its place', lt === 'Plan the exam week for me' && last().body.messages.length === n0 - 1);
      // voice typing
      await page.fill('#ch-text', 'Please');
      await page.click('#ch-mic');
      ok('the first time, voice typing says the browser hears it', await page.locator('.ch-micask').count() === 1);
      await page.click('[data-act=ai-mic-ok]'); await page.waitForTimeout(250);
      ok('what you say is typed in the box', await page.inputValue('#ch-text') === 'Please plan my exams ' && !(await page.locator('#ch-mic').getAttribute('class')).includes(' on'), await page.inputValue('#ch-text'));
      await page.fill('#ch-text', '');
      // forget one memory
      await page.evaluate(() => localStorage.setItem('gc_ai_memory', JSON.stringify([{ t: 'Likes mornings' }, { t: 'Football on Tuesday' }])));
      if ((+process.env.VW || 1360) <= 800) await page.click('[data-act=ai-side]:visible');
      await page.click('[data-act=ai-settings]:visible');
      await page.click('.ch-guide summary >> text=What it remembers');
      await page.click('[data-memx="0"]');
      ok('one remembered fact can be forgotten on its own', await page.evaluate(() => JSON.parse(localStorage.getItem('gc_ai_memory')).map(x => x.t).join('|')) === 'Football on Tuesday' && /\(1\)/.test(await page.locator('.ch-guide summary >> text=What it remembers').textContent()));
      await page.click('[data-ok]');
    }
    // 2.46.0: plan card, quick replies, pins, goal chats, budget and price check
    {
      await page.click('[data-act=ai-new]:visible').catch(async () => { await page.click('[data-act=ai-side]:visible'); await page.click('[data-act=ai-new]:visible'); });
      if ((+process.env.VW || 1360) <= 800 && await page.locator('.ch-scrim').isVisible()) await page.locator('.ch-scrim').dispatchEvent('click');
      const d1 = await day(1), d2 = await day(2), d3 = await day(3);
      queue.push({ content: [{ type: 'text', text: 'Here is a plan.' }, { type: 'tool_use', id: 'pp1', name: 'propose_plan', input: { title: 'Exam week', items: [{ title: 'Read chapter 7', goal_id: 'ex', minutes: 45, day: d1 }, { title: 'Flashcards', goal_id: 'es', minutes: 20, day: d2 }, { task_id: 't14', title: 'Maths: chapter 6 exercises', day: d3 }] } }] });
      queue.push({ content: [{ type: 'text', text: 'Tick what you want and press Apply.' }] });
      await page.fill('#ch-text', 'Plan my exam week'); await page.keyboard.press('Enter'); await idle();
      ok('plan card: the plan shows as a list with ticks and a small week', await page.locator('.ch-pl-r').count() === 3 && await page.locator('.ch-pl-wk .ch-pl-c').count() === 3);
      ok('plan card: nothing was changed yet', await page.evaluate(() => window.PluginAPI.getTasks().then(t => !t.some(x => x.title === 'Read chapter 7'))));
      ok('plan card: no quick replies while the plan waits', await page.locator('.ch-quick').count() === 0);
      await shot('21-plan');
      await page.click('.ch-pl-ck >> nth=1');
      ok('plan card: unticking a row greys it out and updates the count', await page.locator('.ch-pl-r.off').count() === 1 && /2 of 3/.test(await page.locator('.ch-pl-h').textContent()));
      const d4 = await day(4);
      await page.selectOption('.ch-pl-day >> nth=0', d4);
      ok('plan card: changing the day moves it in the week', await page.locator('.ch-pl-d[data-pday="' + d4 + '"] .ch-pl-c').count() === 1);
      await page.click('[data-act=ai-plan-go]'); await page.waitForTimeout(400);
      const tk = await page.evaluate(() => window.PluginAPI.getTasks());
      const nt = tk.find(x => x.title === 'Read chapter 7'), mv = tk.find(x => x.id === 't14');
      ok('plan card: Apply adds the ticked new task on its new day and moves the old one', nt && nt.projectId === 'ex' && nt.dueDay === d4 && !tk.some(x => x.title === 'Flashcards') && mv.dueDay === d3, JSON.stringify(nt));
      ok('plan card: it says what was done and the AI is told', /Added 1 task, moved 1, left out 1/.test(await page.locator('.ch-pl-done').textContent()) && await page.evaluate(() => { const c = window.__gcChat.CH.chats.find(x => x.id === window.__gcChat.CH.curId); return c.notes.some(n => /applied your plan "Exam week"/.test(n)); }));
      // quick replies
      ok('quick replies sit under the last answer', await page.locator('.ch-quick .ch-qr').count() === 4);
      queue.push({ content: [{ type: 'text', text: 'Short version.' }] });
      await page.click('.ch-qr >> text=Shorter'); await idle();
      ok('a quick reply sends its words', last().body.messages[last().body.messages.length - 1].content.filter(b => b.type === 'text').pop().text === 'Say that shorter.');
      // pin a chat with the star
      if (await page.locator('#ch-side').isHidden()) await page.click('[data-act=ai-side]:visible');
      const cid = await page.evaluate(() => window.__gcChat.CH.curId);
      await page.click('.ch-it[data-id="' + cid + '"] .ch-star', { force: true });
      ok('the star pins the chat at the top, under "Pinned"', await page.evaluate(() => window.__gcChat.CH.chats[0].pin === true) && /Pinned/.test(await page.locator('#ch-side').textContent()) && await page.locator('.ch-star.on').count() === 1);
      await shot('22-pinned');
      await page.click('.ch-it[data-id="' + cid + '"] .ch-star', { force: true });
      ok('clicking the star again unpins it', await page.locator('.ch-star.on').count() === 0);
      if ((+process.env.VW || 1360) <= 800 && await page.locator('.ch-scrim').isVisible()) await page.locator('.ch-scrim').dispatchEvent('click');
      // pin a chat to a goal
      await page.click('[data-act=ai-goal-pin]:visible');
      await page.click('.ch-glist [data-g=job]');
      ok('a chat can be pinned to a goal; the goal shows at the top', await page.locator('.ch-gpin:not(.add)').count() > 0 && /Get a second job/.test(await page.locator('.ch-gpin:visible').first().textContent()));
      queue.push({ content: [{ type: 'text', text: 'On it.' }] });
      await page.fill('#ch-text', 'What next?'); await page.keyboard.press('Enter'); await idle();
      ok('the AI is told which goal the chat is about', /This chat is about the goal "Get a second job"/.test(last().body.messages[last().body.messages.length - 1].content[0].text));
      // ask AI from a goal's menu and a task's menu
      ok('goal and task menus have "Ask AI"', await page.evaluate(() => /data-k="askai"|askai/.test(window.__gcChat.r11gMenuHtml('es'))));
      await page.evaluate(() => window.__gcChat.goalChat('es', '')); await page.waitForTimeout(200);
      ok('Ask AI on a goal opens a new chat for that goal, with ideas for it', /Reach B2 level in Spanish/.test(await page.locator('.ch-title').textContent()) && await page.locator('.ch-gsugg .ch-qr').count() > 0);
      await shot('23-goal-chat');
      const gid = await page.evaluate(() => window.__gcChat.CH.curId);
      await page.evaluate(() => window.__gcChat.goalChat('job', 'Help me with the task "Apply: 3 retail roles": ')); await page.waitForTimeout(200);
      ok('Ask AI opens the chat already pinned to that goal, with the task in the box', await page.evaluate(() => window.__gcChat.CH.chats.find(c => c.id === window.__gcChat.CH.curId).goal) === 'job' && /Apply: 3 retail roles/.test(await page.inputValue('#ch-text')));
      await page.evaluate(() => window.__gcChat.goalChat('es', '')); await page.waitForTimeout(200);
      ok('the goal\'s chat is found again, not made twice', await page.evaluate(() => window.__gcChat.CH.curId) === gid);
      await page.fill('#ch-text', '');
      // price check before a big job
      await page.evaluate(() => { const C = window.__gcChat.CH; C.cfg.askOver = 0.000001; C.cfg.model = 'claude-fable-5-2'; C.chats.forEach(c => c.messages.forEach(m => { if (m.meta && m.meta.model === 'claude-fable-5-2') m.meta.usd = 0.2; })); });
      const nreq = await page.evaluate(() => window.__reqs ? window.__reqs.length : 0);
      const dbg = await page.evaluate(() => JSON.stringify([window.__gcChat.CH.cfg, window.__gcChat.costCheck('Rebuild my whole plan', null, null)]));
      await page.fill('#ch-text', 'Rebuild my whole plan'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
      ok('a big job asks first, with the price (learned from past answers) and a cheaper choice', await page.locator('.ch-ask2').count() === 1 && /about \$0\.20/.test(await page.locator('.ch-ask2').textContent()) && await page.locator('[data-act=ai-ask-cheap]').count() === 1, dbg);
      await shot('24-ask');
      queue.push({ content: [{ type: 'text', text: 'Cheaper answer.' }] });
      await page.click('[data-act=ai-ask-cheap]'); await idle();
      ok('the cheaper choice sends it on Sonnet', last().body.model === 'claude-sonnet-5-5' && await page.locator('.ch-ask2').count() === 0);
      await page.fill('#ch-text', 'Again a big one'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
      await page.click('[data-act=ai-ask-no]');
      ok('"Not now" puts the words back in the box and sends nothing', await page.inputValue('#ch-text') === 'Again a big one' && await page.locator('.ch-ask2').count() === 0);
      await page.fill('#ch-text', '');
      // monthly budget
      await page.evaluate(() => { const C = window.__gcChat.CH; C.cfg.askOver = 0; C.cfg.budget = 0.0001; });
      await page.fill('#ch-text', 'Small question'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
      ok('over the monthly budget, it asks before sending', /reached your budget/.test(await page.locator('.ch-ask2').textContent()));
      queue.push({ content: [{ type: 'text', text: 'Sent anyway.' }] });
      await page.click('[data-act=ai-ask-go]'); await idle();
      ok('"Send anyway" sends it', (await page.locator('.ch-ai').last().textContent()).includes('Sent anyway.'));
      await page.evaluate(m => { const C = window.__gcChat.CH; C.cfg.budget = 0; C.cfg.model = m; }, keepModel);
    }
    // 2.47.0: deadline rescue, cheering, habits, weekly review, what if, chat beside any page
    {
      const G = () => window.__gcChat;
      await page.click('[data-act=ai-new]:visible').catch(async () => { await page.click('[data-act=ai-side]:visible'); await page.click('[data-act=ai-new]:visible'); });
      if ((+process.env.VW || 1360) <= 800 && await page.locator('.ch-scrim').isVisible()) await page.locator('.ch-scrim').dispatchEvent('click');
      // a goal due in 4 days that is behind, and 7 weeks of work on every day but one weekday
      const oldJob = await page.evaluate(() => JSON.parse(window.__gcChat.toolGoal ? '""' : '""'));
      const rareW = await page.evaluate(async d5 => {
        window.__oldDl = await window.PluginAPI.loadSyncedData('goal_job').then(x => JSON.parse(x).deadline); await window.__gcChat.AI_RUN.update_goal({ goal_id: 'job', deadline: d5 });
        const pad = n => String(n).padStart(2, '0'), ds = x => x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
        const rare = (new Date().getDay() + 3) % 7, o = {};
        for (let k = 1; k <= 50; k++) { const x = new Date(); x.setDate(x.getDate() - k); if (x.getDay() !== rare) o[ds(x)] = 1800000; }
        const id = await window.PluginAPI.addTask({ title: 'Daily Spanish practice', projectId: 'es' }); await window.PluginAPI.updateTask(id, { timeSpentOnDay: o, timeSpent: Object.keys(o).length * 1800000 });
        await window.__gcChat.hardReload(); return rare;
      }, await day(4));
      await page.click('[data-act=ai-new]:visible').catch(() => {}); await page.evaluate(() => window.__gcChat.CH.cfg && 0); await page.waitForTimeout(150);
      if ((+process.env.VW || 1360) <= 800 && await page.locator('.ch-scrim').isVisible()) await page.locator('.ch-scrim').dispatchEvent('click');
      const rdbg = await page.evaluate(() => JSON.stringify(window.__gcChat.rescueList().map(x => [x.p.id, x.s.k, x.left])) + ' ' + JSON.stringify(window.__gcChat.behindList().map(x => [x.p.id, x.s.k, x.st.g.deadline])));
      ok('rescue: a goal due soon that is behind shows under "Deadline coming"', await page.locator('.ch-resc .ch-attn-r').count() >= 1 && /Get a second job/.test(await page.locator('.ch-resc').textContent()) && /due in 4 days/.test(await page.locator('.ch-resc').textContent()), rdbg);
      ok('rescue: the same goal is not listed twice under "Needs attention"', !(await page.locator('.ch-attn:not(.ch-resc)').count()) || !/Get a second job/.test(await page.locator('.ch-attn:not(.ch-resc)').textContent()));
      const ci = await page.evaluate(() => window.__gcChat.cheerInfo());
      ok('cheer: the streak shows at the top when there is one', ci.streak >= 2 ? /days in a row/.test(await page.locator('.ch-cheer').textContent()) : await page.locator('.ch-cheer').count() === (ci.done >= 3 ? 1 : 0), JSON.stringify(ci));
      const WN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][rareW];
      ok('habits: a weekday with almost no work is noticed', await page.locator('.ch-habit').count() === 1 && (await page.locator('.ch-habit').textContent()).includes('rarely work on ' + WN + 's'));
      const rv = await page.evaluate(() => window.__gcChat.reviewDue());
      ok('weekly review: the card shows only at the end or start of the week', (await page.locator('.ch-ci.rev').count() === 1) === rv);
      await shot('25-start-cards');
      await page.click('[data-act=ai-habit-yes]'); await page.waitForTimeout(300);
      ok('habits: "Keep them free" sets that day to 0 and the tip goes away', await page.evaluate(() => JSON.parse(localStorage.getItem('gc_ai_cfg')).habitNo) && await page.locator('.ch-habit').count() === 0 && /kept free/.test(await page.locator('.toast, [role=status]').allTextContents().then(a => a.join(' '))));
      queue.push({ content: [{ type: 'text', text: 'Here is a rescue plan.' }] });
      await page.click('.ch-resc [data-act=ai-rescue] >> nth=0'); await page.waitForTimeout(150); await idle();
      const rb = last().body, rt = rb.messages[rb.messages.length - 1].content[0].text;
      ok('rescue: one click starts a rescue with hidden steps, on Opus', rb.model === 'claude-opus-5-5' && /Guided start: deadline rescue for the goal "Get a second job" \(goal_id job\)/.test(rt) && /propose_plan/.test(rt) && /^Rescue "Get a second job" before /.test(await page.locator('.ch-bub').last().textContent()));
      const snap = rt;
      ok('the AI is told the habits and the week so far', new RegExp('Habits \\(last 8 weeks\\): .*rarely works on ' + WN).test(JSON.stringify(rb.messages)), JSON.stringify(rb.messages).slice(0, 1500));
      // what if
      const wi = await page.evaluate(async () => { const R = window.__gcChat.AI_RUN.check_goal_feasibility; const a = await R({ goal_id: 'es' }), b = await R({ goal_id: 'es', extra_min_per_day: 30, pause_goal_ids: ['ex'], target: 100 }); return [a.result || a, b.result || b]; });
      ok('what if: more time a day and a paused goal free more time; a smaller target needs less', wi[1].free_for_this_goal_min > wi[0].free_for_this_goal_min && wi[1].work_needed_min < wi[0].work_needed_min && /30 more min.*paused: Pass exams with a 10.*target 100/.test(wi[1].what_if) && !wi[0].what_if, JSON.stringify(wi[1]));
      ok('what if: a guided "What if…?" button', await page.locator('#ch-flows [data-f=whatif]').count() === 1);
      await page.evaluate(() => window.__gcChat.AI_RUN.update_goal({ goal_id: 'job', deadline: window.__oldDl }));
      // the chat beside any page
      if ((+process.env.VW || 1360) >= 1100) {
        await page.click('[data-act=ai-dock]');
        await page.waitForSelector('#ch-dock #ch-root');
        ok('side chat: the chat moves beside the page you were on', await page.locator('#view #ch-root').count() === 0 && await page.locator('#ch-dock').isVisible() && await page.evaluate(() => document.body.classList.contains('gc-docked')) && !(await page.locator('#ch-fab').isVisible()));
        queue.push({ content: [{ type: 'text', text: 'Answer in the side chat.' }] });
        await page.fill('#ch-text', 'Hello from the side'); await page.keyboard.press('Enter'); await idle();
        ok('side chat: you can talk to the AI there', (await page.locator('#ch-dock .ch-ai').last().textContent()).includes('Answer in the side chat.'));
        await page.click('.tabs [data-tab=goals]'); await page.waitForTimeout(200);
        ok('side chat: it stays open when you change page', await page.locator('#ch-dock #ch-root').count() === 1 && (await page.locator('#ch-dock .ch-ai').last().textContent()).includes('Answer in the side chat.'));
        await shot('26-side-chat');
        await page.click('#ch-dock [data-act=ai-dock-x]');
        ok('side chat: X closes it and the chat button comes back', await page.locator('#ch-dock').isHidden() && await page.evaluate(() => !document.body.classList.contains('gc-docked')) && await page.locator('#ch-fab').isVisible());
        await page.click('#ch-fab'); await page.waitForSelector('#ch-dock #ch-root');
        ok('side chat: the chat button opens it beside the page again', await page.locator('#ch-dock').isVisible());
        await page.click('#ch-dock [data-act=ai-dock-full]'); await page.waitForTimeout(200);
        ok('side chat: "full page" opens the normal chat page', await page.locator('#view #ch-root').count() === 1 && await page.locator('#ch-dock').isHidden() && (await page.locator('.ch-ai').last().textContent()).includes('Answer in the side chat.'));
      } else ok('phone: no side chat button', await page.locator('[data-act=ai-dock]').count() === 0);
      {
      await page.evaluate(() => { const b = document.getElementById('ch-msgs'); b.scrollTop = 0; b.dispatchEvent(new Event('scroll')); }); await page.waitForTimeout(100);
      const dn = await page.locator('#ch-down').boundingBox(), fl = await page.locator('#ch-form').boundingBox();
      ok('the "newest message" button sits above the message box and its buttons', !dn || dn.y + dn.height <= fl.y + 1, JSON.stringify([dn, fl]));
    }
    ok('no script errors so far', errs.length === 0, errs.join(' | '));
    }
    // 2.40.0: check-in and one-click fix
    queue.push({ content: [{ type: 'text', text: 'Check-in done.' }] });
    await page.click('#ch-flows [data-f=checkin]'); await idle();
    const ci = last().body;
    ok('check-in: steps go along hidden, the bubble says "End of day check-in"', /Guided start: end of day check-in/.test(ci.messages[ci.messages.length - 1].content[0].text) && (await page.locator('.ch-bub').last().textContent()) === 'End of day check-in');
    const nBehind = await page.evaluate(() => window.__gcChat.behindList().length);
    if (nBehind) {
      await page.click('[data-act=ai-new]:visible'); await page.waitForSelector('.ch-attn-r');
      ok('start screen lists goals that need attention, each with Fix it', await page.locator('.ch-attn-r').count() === Math.min(3, nBehind) && await page.locator('.ch-attn-b').count() === Math.min(3, nBehind));
      queue.push({ content: [{ type: 'text', text: 'Here is the fix.' }] });
      const fid = await page.locator('.ch-attn-b').first().getAttribute('data-id');
      await page.click('.ch-attn-b >> nth=0'); await page.waitForTimeout(150); await idle();
      const fx = last().body;
      ok('Fix it: one click sends the goal with hidden steps, on Opus, no question first', fx.model === 'claude-opus-5-5' && new RegExp('Guided start: fix the goal .*goal_id ' + fid).test(fx.messages[fx.messages.length - 1].content[0].text) && /^Fix my goal "/.test(await page.locator('.ch-bub').last().textContent()));
      ok('a Fix chip sits with the guided buttons', await page.locator('#ch-flows [data-act=ai-fix]').count() === 1);
    } else ok('test data has a goal that is behind', false);
    await page.evaluate(m => { window.__gcChat.CH.cfg.model = m; }, keepModel);
    if (await page.locator('#ch-side').isHidden()) await page.click('[data-act=ai-side]:visible');
    await page.click('.ch-it[data-id="' + prevId + '"]'); await page.waitForTimeout(200);
    // settings changes with undo
    queue.push({ content: [{ type: 'tool_use', id: 'n10', name: 'set_day_limits', input: { limits: { monday: 240, sunday: 0 } } }, { type: 'tool_use', id: 'n11', name: 'set_days_off', input: { add: [{ from: await day(20), to: await day(22), label: 'Trip' }] } }, { type: 'tool_use', id: 'n12', name: 'add_steps', input: { task_id: 't3', steps: [{ title: 'Step one', minutes: 10 }, { title: 'Step two', minutes: 15 }] } }, { type: 'tool_use', id: 'n13', name: 'update_tasks', input: { changes: [{ task_id: 't3', notes: 'Use the red deck' }] } }] });
    queue.push({ content: [{ type: 'text', text: 'Changed.' }] });
    const lim0 = await page.evaluate(() => window.__gcChat.toolOverview().daily_limit_min_by_weekday.monday);
    await page.fill('#ch-text', 'more time on monday, trip in 3 weeks'); await page.keyboard.press('Enter');
    await page.waitForSelector('[data-act=ai-approve]');
    const pv = await page.locator('.ch-acts').last().textContent();
    ok('previews in plain words: limits, day off, steps, notes', /daily limits: Sun 0m|daily limits:.*Mon 4h/.test(pv) && /Day off:.*Trip/.test(pv) && /into 2 steps/.test(pv) && /write notes/.test(pv), pv);
    await page.click('[data-act=ai-approve]'); await idle();
    const ov2 = await page.evaluate(() => window.__gcChat.toolOverview());
    ok('limits and day off are saved', ov2.daily_limit_min_by_weekday.monday === 240 && ov2.daily_limit_min_by_weekday.sunday === 0 && ov2.days_off.some(x => x.label === 'Trip'), JSON.stringify(ov2.days_off));
    ok('steps and notes are on the task', await page.evaluate(async () => { const ts = await window.PluginAPI.getTasks(); return ts.filter(t => t.parentId === 't3').length === 2 && ts.find(t => t.id === 't3').notes === 'Use the red deck'; }));
    await page.click('.ch-act:has-text("daily limits") [data-act=ai-undo]'); await page.waitForFunction(m => window.__gcChat.toolOverview().daily_limit_min_by_weekday.monday === m, lim0);
    ok('undo puts the old limits back', true);
    // deleting always asks, even with "ask me first" off
    await page.evaluate(() => { window.__gcChat.CH.cfg.confirm = false; });
    const n0 = await page.evaluate(async () => (await window.PluginAPI.getTasks()).length);
    queue.push({ content: [{ type: 'tool_use', id: 'n14', name: 'delete_tasks', input: { task_ids: ['t3'] } }] });
    queue.push({ content: [{ type: 'text', text: 'Left it.' }] });
    await page.fill('#ch-text', 'delete the vocab task'); await page.keyboard.press('Enter');
    await page.waitForSelector('[data-act=ai-decline]');
    ok('delete asks first even when asking is switched off, and says it cannot be undone', /cannot be undone/.test(await page.locator('.ch-acts').last().textContent()));
    await page.click('[data-act=ai-decline]'); await idle();
    ok('declined delete removes nothing', await page.evaluate(async () => (await window.PluginAPI.getTasks()).length) === n0 && results(last())[0].is_error === true);
    await page.evaluate(() => { window.__gcChat.CH.cfg.confirm = true; });
    ok('every tool has a runner and a valid schema', await page.evaluate(() => { const C = window.__gcChat; return C.AI_TOOLS.every(t => typeof C.AI_RUN[t.name] === 'function' && t.input_schema.type === 'object' && t.description.length > 20); }));
    await page.click('[data-act=ai-new]:visible');
    // 8b2. 2.38.0: balance for Claude (typed in, counted down) and usage per service
    ok('without a balance: an "Add balance" button and this month\'s tokens', /Add balance/.test(await page.locator('#ch-balbox').textContent()) && /tokens/.test(await page.locator('#ch-balbox').textContent()) && /Balance/.test(await page.locator('#ch-balchip').textContent()));
    await page.click('#ch-balchip button');
    ok('balance dialog explains that Claude does not tell apps the balance', /does not let apps read your balance/.test(await page.locator('.modal').textContent()) && /platform\.claude\.com/.test(await page.locator('.modal').textContent()));
    await page.fill('[data-bal=anthropic]', '20'); await page.click('[data-balsave=anthropic]');
    await page.click('.modal [data-x]');
    ok('typed balance shows in the side card and the header', /≈ \$20\.00 left of \$20\.00/.test(await page.locator('#ch-balbox').textContent()) && /≈ \$20\.00 left/.test(await page.locator('#ch-balchip').textContent()), await page.locator('#ch-balbox').textContent());
    queue.push({ content: [{ type: 'text', text: 'Counted.' }] });
    await page.fill('#ch-text', 'count me'); await page.keyboard.press('Enter'); await idle();
    const bi = await page.evaluate(() => window.__gcChat.balInfo('anthropic'));
    ok('each answer is taken off the balance, and the answers left are estimated', bi.kind === 'est' && bi.left < 20 && bi.left > 19.9 && bi.answers > 100, JSON.stringify(bi));
    await shot('11-balance');
    // 8c. 2.36.0: other AI services: OpenRouter and Gemini
    await page.click('#ch-pick'); await page.click('.ch-ptab[data-p=openrouter]');
    ok('a service without a key shows how to connect it', await page.locator('#mm-key').count() === 1 && /openrouter\.ai/.test(await page.locator('.ch-conn').textContent()));
    await page.fill('#mm-key', 'sk-or-wrong'); await page.click('[data-mm=connect]');
    await page.waitForFunction(() => /did not accept/.test(document.getElementById('mm-msg').textContent));
    await page.fill('#mm-key', 'sk-or-good'); await page.click('[data-mm=connect]');
    await page.waitForSelector('.ch-mrow');
    ok('OpenRouter: the model list is loaded live; models without tools and batch copies are left out', await page.locator('.ch-mrow').count() === 2 && /\$3 in · \$15 out/.test(await page.locator('.ch-mrow').first().textContent()) && /free/.test(await page.locator('.ch-mrow').nth(1).textContent()));
    await page.fill('#mm-q', 'big PRO');
    ok('search narrows the list and keeps the cursor in the box', await page.locator('.ch-mrow').count() === 1 && await page.evaluate(() => document.activeElement.id === 'mm-q'));
    await shot('10-openrouter');
    await page.click('.ch-mrow');
    await page.click('.modal [data-x]');
    await page.waitForFunction(() => /\$7\.25 left/.test(document.getElementById('ch-balchip').textContent));
    ok('OpenRouter: the real balance comes from the service, with no "≈"', /\$7\.25 left of \$10\.00/.test(await page.locator('#ch-balbox').textContent()) && !/≈/.test(await page.locator('#ch-balchip').textContent()));
    await page.click('#ch-pick');
    ok('the chosen model is now in use', /Now using: OpenRouter · Acme: Big Pro/.test(await page.locator('.ch-now').textContent()) && /Acme: Big Pro/.test(await page.locator('#ch-pick').textContent()));
    await page.click('.modal [data-x]');
    oq.push({ reasoning: 'Let me look at the goals.', calls: [{ id: 'call:1', name: 'get_overview', input: {} }, { id: 'call_2', name: 'search_tasks', input: { query: 'vocabulary' } }] });
    oq.push({ text: 'You have **three goals**. All fine.', cost: 0.0123 });
    await page.fill('#ch-text', 'how many goals do I have'); await page.keyboard.press('Enter'); await idle();
    const o1 = oreqs[0], o2 = oreqs[1];
    ok('OpenRouter request: address, key, model, tools in OpenAI form, effort, usage asked', /openrouter\.ai\/api\/v1\/chat\/completions$/.test(o1.url) && o1.headers.authorization === 'Bearer sk-or-good' && o1.body.model === 'acme/big-pro' && o1.body.tools.length === 29 && o1.body.tools[0].type === 'function' && o1.body.tools[0].function.parameters.type === 'object' && o1.body.reasoning.effort === 'medium' && o1.body.usage.include === true && o1.body.stream === true);
    ok('system prompt first, then the user message with the time line', o1.body.messages[0].role === 'system' && o1.body.messages[1].role === 'user' && /^Current local time: /.test(o1.body.messages[o1.body.messages.length - 1].content));
    const ai2 = o2.body.messages.findIndex(m => m.tool_calls), am = o2.body.messages[ai2];
    ok('the assistant turn goes back whole: both tool calls, arguments joined, reasoning data with its signature', am.role === 'assistant' && am.tool_calls.length === 2 && am.tool_calls[0].id === 'call_1' && am.tool_calls[1].function.arguments === '{"query":"vocabulary"}' && am.reasoning_details[0].text === 'Let me look at the goals.' && am.reasoning_details[0].signature === 'rsig' && am._in === undefined);
    ok('each tool result goes back as its own tool message', o2.body.messages[ai2 + 1].role === 'tool' && o2.body.messages[ai2 + 1].tool_call_id === 'call_1' && JSON.parse(o2.body.messages[ai2 + 1].content).goals.length === 3 && o2.body.messages[ai2 + 2].tool_call_id === 'call_2');
    const metaO = await page.locator('.ch-meta').last().textContent();
    ok('answer shown with the cost the service reported, tokens and model name', /three goals/.test(await page.locator('.ch-thread').textContent()) && /\$0\.0243/.test(metaO) && /6,400 tokens/.test(metaO) && /Acme: Big Pro · 2 steps/.test(metaO), metaO);
    ok('the reasoning is shown as a thought note', await page.locator('.ch-think').count() >= 1);
    // Gemini: a call arrives whole with Google's extra data, which must go back untouched; no price is reported
    await page.click('#ch-pick'); await page.click('.ch-ptab[data-p=gemini]');
    await page.fill('#mm-key', 'AIza-good'); await page.click('[data-mm=connect]'); await page.waitForSelector('.ch-mrow');
    ok('Gemini: only chat models are listed', await page.locator('.ch-mrow').count() === 1 && /gemini-9-pro/.test(await page.locator('.ch-mrow').textContent()));
    await page.click('.ch-mrow'); await page.click('.modal [data-x]');
    oq.push({ whole: true, calls: [{ id: 'g1', name: 'get_calendar', input: { from: d0, to: d0 }, extra: { extra_content: { google: { thought_signature: 'GSIG' } } } }] });
    oq.push({ text: 'Today is light.' });
    await page.fill('#ch-text', 'and today?'); await page.keyboard.press('Enter'); await idle();
    const g1 = oreqs[oreqs.length - 2], g2 = oreqs[oreqs.length - 1];
    ok('Gemini request: Google address, key, model, thinking depth, usage asked', /generativelanguage\.googleapis\.com\/v1beta\/openai\/chat\/completions$/.test(g1.url) && g1.headers.authorization === 'Bearer AIza-good' && g1.body.model === 'gemini-9-pro' && g1.body.reasoning_effort === 'medium' && g1.body.stream_options.include_usage === true);
    ok('turns written by another model are passed on as plain text only', g1.body.messages.every(m => m.role !== 'tool' && !m.tool_calls) && g1.body.messages.some(m => m.role === 'assistant' && /three goals/.test(m.content)));
    const gm = g2.body.messages[g2.body.messages.length - 2];
    ok('Gemini\'s own call goes back with its thought signature', gm.tool_calls[0].extra_content.google.thought_signature === 'GSIG' && g2.body.messages[g2.body.messages.length - 1].role === 'tool');
    ok('no price from the service: the line says so instead of inventing one', /cost not reported/.test(await page.locator('.ch-meta').last().textContent()));
    // an optional setting is refused once: asked again without it
    oq.push({ status: 400, message: 'Unknown parameter reasoning_effort' }); oq.push({ text: 'Ok then.' });
    await page.fill('#ch-text', 'thanks'); await page.keyboard.press('Enter'); await idle();
    ok('a refused extra setting is dropped and the answer still comes', oreqs[oreqs.length - 1].body.reasoning_effort === undefined && /Ok then/.test(await page.locator('.ch-thread').textContent()));
    // back to Claude in the same chat
    await page.click('#ch-pick'); await page.click('.ch-ptab[data-p=anthropic]'); await page.click('.ch-mod[data-m=claude-sonnet-5-5]'); await page.click('.modal [data-x]');
    queue.push({ content: [{ type: 'text', text: 'Back with Claude.' }] });
    await page.fill('#ch-text', 'one more'); await page.keyboard.press('Enter'); await idle();
    const cb = last().body;
    ok('back to Claude: a clean history (role + content only, no foreign reasoning, every tool call answered)', cb.model === 'claude-sonnet-5-5' && cb.messages.every(m => Object.keys(m).sort().join() === 'content,role') && !cb.messages.some(m => m.content.some(b => b.type === 'thinking')) && cb.messages.every((m, i) => m.role !== 'assistant' || m.content.filter(b => b.type === 'tool_use').every(u => cb.messages[i + 1].content.some(b => b.type === 'tool_result' && b.tool_use_id === u.id))));
    if (await page.locator('#ch-side').isHidden()) await page.click('[data-act=ai-side]:visible'); await page.click('[data-act=ai-settings]:visible');
    ok('settings list the three connected services', await page.locator('.ch-crow').count() === 4 && await page.locator('.ch-crow [data-rm]').count() === 3);
    await page.click('.modal [data-ok]');
    const phone = (+process.env.VW || 1360) <= 800;
    await page.click('[data-act=ai-side]:visible');
    ok(phone ? 'phone: the list of chats opens over the chat' : 'the list of chats can be hidden', phone ? await page.locator('#ch-side').isVisible() : !(await page.locator('#ch-side').isVisible()));
    if (!phone) await page.click('[data-act=ai-side]:visible');
    await page.click('.ch-side [data-act=ai-new]');
    if (phone) ok('phone: the list closes after New chat', await page.locator('#ch-side').isHidden());
    // 9. typing with real keys is not taken by the page's keyboard shortcuts
    await page.click('#ch-text'); await page.keyboard.type('n g t ? / d 1 2 hello', { delay: 5 });
    ok('typed text stays in the box and the page did not move', await page.inputValue('#ch-text') === 'n g t ? / d 1 2 hello' && await page.locator('#ch-root').count() === 1 && await page.locator('.modal').count() === 0);
    ok('no script errors', errs.length === 0, errs.join(' | '));
    // 10. inside My Productivity (the app passes the page as ?tab= and hides the tab row)
    const hp = await ctx.newPage(); const herrs = []; hp.on('pageerror', e => herrs.push(e.message));
    await hp.route('http://plugin.test/host', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"><header class="header-wrapper" style="height:64px;font:600 28px serif;padding:10px">Goals &amp; Calendar</header><div class="plugin-index-container"><iframe src="/" style="border:0;width:100vw;height:calc(100vh - 84px)"></iframe></div></body>' }));
    await hp.route('http://plugin.test/', r => r.fulfill({ contentType: 'text/html', body: page0(dark) }));
    await hp.goto('http://plugin.test/host#/plugins/goals-calendar/index?tab=today');
    const fr = hp.frameLocator('iframe');
    await fr.locator('#ch-fab').click();
    await hp.waitForFunction(() => /tab=chat/.test(location.hash));
    ok('hosted: the chat button opens the chat and the app address follows', await fr.locator('#ch-root').count() === 1);
    ok('hosted: the app title bar goes away while the chat is open', await hp.locator('.header-wrapper').isHidden());
    await hp.evaluate(() => { history.pushState(null, '', '#/plugins/goals-calendar/index?tab=chat'); });
    await hp.waitForTimeout(700);
    if (shots) await hp.screenshot({ path: path.join(shots, 'chat-5-hosted' + (dark ? '-dark' : '-light') + '.png') });
    await hp.evaluate(() => { history.pushState(null, '', '#/plugins/goals-calendar/index?tab=today'); });
    await fr.locator('#ch-fab').waitFor({ state: 'visible' });
    ok('hosted: the title bar comes back on other pages', await hp.locator('.header-wrapper').isVisible());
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
