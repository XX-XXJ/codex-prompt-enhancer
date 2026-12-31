// End-to-end check against an installed Codex, using throwaway state and a mocked local model.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const scripts = path.join(root, 'plugins/prompt-enhancer/scripts');
const profile = mkdtempSync(path.join(tmpdir(), 'prompt-enhancer-codex-'));
const codex = process.env.PROMPT_ENHANCER_CODEX || 'codex';
process.env.CODEX_HOME = profile;
delete process.env.PROMPT_ENHANCER_DATA;
const childEnv = { ...process.env, CODEX_HOME: profile, CODEX_SQLITE_HOME: profile };
for (const key of Object.keys(childEnv)) {
  if (/^(?:https?_proxy|all_proxy|openai_api_key|codex_api_key)$/iu.test(key)) delete childEnv[key];
}
childEnv.NO_PROXY = 'localhost,127.0.0.1,::1';
Object.assign(process.env, { CODEX_SQLITE_HOME: profile });
const requests = [];
const modelOutputs = [];
const textPrompt = '嗯，麻烦确认测试按钮是否可用，不要修改任何文件。';
const imagePath = path.join(profile, 'fixture.png');
const fixturePng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==', 'base64');
const hookHeader = '提示词优化：以下 JSON 字符串';
const server = createServer(async (req, res) => {
  try {
    let body = '';
    for await (const chunk of req.setEncoding('utf8')) body += chunk;
    if (!req.url.endsWith('/responses')) { res.writeHead(404).end(); return; }
    requests.push(JSON.parse(body));
    const output = modelOutputs.shift() ?? 'OK';
    const item = { id: 'msg_smoke', type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: output, annotations: [] }] };
    const events = [
      { type: 'response.output_item.added', output_index: 0, item: { ...item, status: 'in_progress', content: [] } },
      { type: 'response.output_text.delta', item_id: item.id, output_index: 0, content_index: 0, delta: output },
      { type: 'response.output_item.done', output_index: 0, item },
      { type: 'response.completed', response: { id: 'resp_smoke', status: 'completed', output: [item], usage: { input_tokens: 10, output_tokens: 1, total_tokens: 11 } } }
    ];
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    for (const event of events) res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    res.end();
  } catch { res.writeHead(500).end(); }
});
function sync(file, args) {
  const result = spawnSync(file, args, { cwd: profile, env: childEnv, encoding: 'utf8', windowsHide: true, timeout: 20_000 });
  assert.equal(result.status, 0, `${args.join(' ')}: ${result.error || result.stderr || result.stdout}`);
  return result.stdout;
}
// Same hidden MCP host thread used by the desktop settings renderer. No turn is started here.
async function withAppServer(run) {
  const child = spawn(codex, ['app-server', '--stdio'], { cwd: profile, env: childEnv, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  const lines = createInterface({ input: child.stdout });
  const closed = once(child, 'close').catch(() => {});
  let id = 0;
  const pending = new Map();
  const send = message => child.stdin.write(JSON.stringify(message) + '\n');
  const call = (method, params) => new Promise((resolve, reject) => {
    const requestId = ++id;
    const timer = setTimeout(() => { pending.delete(requestId); reject(new Error(method + ' timed out')); }, 25_000);
    pending.set(requestId, message => {
      clearTimeout(timer); pending.delete(requestId);
      if (message.error) reject(new Error(method + ': ' + JSON.stringify(message.error)));
      else resolve(message.result);
    });
    send({ id: requestId, method, params });
  });
  lines.on('line', line => { const message = JSON.parse(line); pending.get(message.id)?.(message); });
  child.on('error', error => { for (const complete of pending.values()) complete({ error: { message: error.message } }); });
  child.stdin.on('error', error => { for (const complete of pending.values()) complete({ error: { message: error.message } }); });
  child.on('close', () => { for (const complete of pending.values()) complete({ error: { message: 'App Server closed' } }); });
  try {
    await call('initialize', { clientInfo: { name: 'prompt_enhancer_smoke', version: '1' }, capabilities: { experimentalApi: true } });
    send({ method: 'initialized' });
    return await run(call);
  } finally { lines.close(); child.stdin.end(); await closed; }
}
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  writeFileSync(imagePath, fixturePng);
  writeFileSync(path.join(profile, 'config.toml'), `model = "gpt-5"\nmodel_provider = "local-smoke"\napproval_policy = "never"\n[features]\nhooks = true\n[model_providers.local-smoke]\nname = "local-smoke"\nbase_url = "http://127.0.0.1:${server.address().port}/v1"\nrequest_max_retries = 0\nstream_max_retries = 0\nwire_api = "responses"\nrequires_openai_auth = false\n`);
  sync(codex, ['plugin', 'marketplace', 'add', root, '--json']);
  sync(codex, ['plugin', 'add', 'prompt-enhancer@local-prompt-tools', '--json']);
  await withAppServer(async call=>{
    const plugin=(await call('plugin/read',{marketplacePath:path.join(root,'.agents/plugins/marketplace.json'),pluginName:'prompt-enhancer'})).plugin;
    assert.deepEqual(plugin.hooks,[]);
    assert.match(JSON.stringify(plugin.skills),/optimize-prompt/);
    assert.match(JSON.stringify(plugin.skills),/iterate-prompt/);
    assert.match(JSON.stringify(plugin.skills),/review-prompt/);
    const {thread}=await call('thread/start',{ephemeral:true,permissions:':read-only',threadSource:'mcp_extension_host'});
    const tool=(tool,args={})=>call('mcpServer/tool/call',{threadId:thread.id,server:'prompt_enhancer_settings',tool,arguments:args});
    const form=await tool('read_settings');
    assert.ok(form.structuredContent?.values.mode,JSON.stringify(form));
    const model=form.structuredContent.schema.properties.model.enum[1];
    const saved=await tool('update_settings',{set:{model}});
    assert.equal(saved.structuredContent?.values.model,model);
    if(saved.structuredContent.values.effort) await tool('update_settings',{set:{effort:'high'}});
    assert.equal(requests.length,0);
    const draft='  嗯，，请检查 src/api.ts 的 {{ component }}，不要修改文件。\n  保留这个文本示例：$optimize-prompt';
    const optimized='检查 `src/api.ts` 的 {{ component }}。不要修改文件。保留文本示例 $optimize-prompt。';
    modelOutputs.push(optimized);
    const response=await tool('optimize_prompt',{draft:'[@提示词优化](plugin://prompt-enhancer@local-prompt-tools) '+draft});
    assert.equal(response.content[0].text,'```\n'+optimized+'\n```',JSON.stringify(response));
    const req=requests.at(-1);
    assert.equal(req.tools?.length??0,0);
    const userText=req.input.filter(item=>item.role==='user').flatMap(item=>item.content).at(-1).text;
    assert.deepEqual(JSON.parse(userText),{draft});
    assert.ok(JSON.stringify(req).includes('文字编辑'),'Missing instructions');
    assert.ok(JSON.stringify(req).includes('不增补要求或标题'),'Missing base mode instructions');
    if(saved.structuredContent.values.effort) assert.equal(req.reasoning.effort,'high');

    modelOutputs.push(optimized.replace('src/api.ts','src/api.ts.bak'));
    const rejected=await tool('optimize_prompt',{draft});
    assert.equal(rejected.isError,true);
    assert.match(rejected.content[0].text,/未完整保留/);

    const requestCount=requests.length;
    const incomplete=await tool('iterate_prompt',{previousPrompt:optimized,feedback:'   '});
    assert.equal(incomplete.isError,true);
    assert.equal(requests.length,requestCount);

    const iteration={
      previousPrompt:'  '+optimized+'\n',
      feedback:'  将文件改为 src/client.ts。\n  保持只读。'
    };
    const revised=optimized.replace('src/api.ts','src/client.ts');
    modelOutputs.push(revised);
    const revision=await tool('iterate_prompt',iteration);
    assert.equal(revision.content[0].text,'```\n'+revised+'\n```',JSON.stringify(revision));
    const iterationRequest=requests.at(-1);
    assert.equal(iterationRequest.tools?.length??0,0);
    const iterationText=iterationRequest.input.filter(item=>item.role==='user').flatMap(item=>item.content).at(-1).text;
    assert.deepEqual(JSON.parse(iterationText),iteration);
    assert.ok(JSON.stringify(iterationRequest).includes('只修改反馈明确涉及的内容'));
    assert.equal(iterationRequest.model,req.model);

    const beforeReplacement=requests.length;
    const replaced=await tool('replace_prompt_text',{previousPrompt:optimized,oldText:'src/api.ts',newText:'src/client.ts'});
    assert.equal(replaced.content[0].text,'```\n'+revised+'\n```',JSON.stringify(replaced));
    const deleted=await tool('replace_prompt_text',{previousPrompt:optimized,oldText:'不要修改文件。',newText:''});
    assert.equal(deleted.content[0].text,'```\n'+optimized.replace('不要修改文件。','')+'\n```',JSON.stringify(deleted));
    assert.equal(requests.length,beforeReplacement);

    const reviewFields={original:optimized,candidate:revised.replace('不要修改文件。','修复文件。')};
    const same=await tool('review_prompt',{original:optimized,candidate:optimized});
    assert.match(same.content[0].text,/两份提示词逐字相同/);
    const missing=await tool('review_prompt',{original:optimized});
    assert.equal(missing.isError,true);
    assert.equal(requests.length,beforeReplacement);

    const finding={
      originalExcerpt:'不要修改文件。',
      candidateExcerpt:'修复文件。',
      problem:'只读要求被改成了修复要求。',
      feedback:'恢复只读要求，禁止修改文件。',
    };
    modelOutputs.push(JSON.stringify({verdict:'revise',findings:[finding]}));
    const assessed=await tool('review_prompt',reviewFields);
    assert.match(assessed.content[0].text,/建议修订/);
    assert.match(assessed.content[0].text,/恢复只读要求，禁止修改文件/u);
    assert.match(assessed.content[0].text,/恢复原稿中的文字 "src\/api\.ts"/u);
    assert.equal(requests.length,beforeReplacement+1);
    const reviewRequest=requests.at(-1);
    assert.equal(reviewRequest.tools?.length??0,0);
    const reviewText=reviewRequest.input.filter(item=>item.role==='user').flatMap(item=>item.content).at(-1).text;
    assert.deepEqual(JSON.parse(reviewText),reviewFields);
    assert.ok(JSON.stringify(reviewRequest).includes('只返回评估 JSON'));
    assert.equal(reviewRequest.model,req.model);
    if(saved.structuredContent.values.effort) assert.equal(reviewRequest.reasoning.effort,'high');

    modelOutputs.push(JSON.stringify({verdict:'revise',findings:[{...finding,originalExcerpt:'原稿没有这一句'}]}));
    const unverified=await tool('review_prompt',reviewFields);
    assert.equal(unverified.isError,true);
    assert.match(unverified.content[0].text,/引文无法在对应的提示词中核对/);
    console.log('Optimization, iteration and evidence-checked review verified with isolated Codex calls',req.model);
  });
} finally {
  server.closeAllConnections();
  server.close();
  if (path.resolve(path.dirname(profile)) === path.resolve(tmpdir()) && path.basename(profile).startsWith('prompt-enhancer-codex-')) {
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 }); } catch { console.error(`Could not clean the temporary profile: ${profile}`); }
  }
}
