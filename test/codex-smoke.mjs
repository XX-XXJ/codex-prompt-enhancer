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

const root = fileURLToPath(new URL('..', import.meta.url));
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
const optimizations = [];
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
    const item = { id: 'msg_smoke', type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'OK', annotations: [] }] };
    const events = [
      { type: 'response.output_item.added', output_index: 0, item: { ...item, status: 'in_progress', content: [] } },
      { type: 'response.output_text.delta', item_id: item.id, output_index: 0, content_index: 0, delta: 'OK' },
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
    const {thread}=await call('thread/start',{ephemeral:true,permissions:':read-only',threadSource:'mcp_extension_host'});
    const tool=(tool,args={})=>call('mcpServer/tool/call',{threadId:thread.id,server:'prompt_enhancer_settings',tool,arguments:args});
    const form=await tool('read_settings');
    assert.ok(form.structuredContent?.values.mode,JSON.stringify(form));
    const model=form.structuredContent.schema.properties.model.enum[1];
    const saved=await tool('update_settings',{set:{model}});
    assert.equal(saved.structuredContent?.values.model,model);
    if(saved.structuredContent.values.effort) await tool('update_settings',{set:{effort:'high'}});
    assert.equal(requests.length,0);
    const draft='  嗯，，请修改文件并删除测试目录。\n  保留这个文本示例：$optimize-prompt';
    const response=await tool('optimize_prompt',{draft:'[@提示词优化](plugin://prompt-enhancer@local-prompt-tools) '+draft});
    assert.equal(response.content[0].text,'```\nOK\n```',JSON.stringify(response));
    const req=requests.at(-1);
    assert.equal(req.tools?.length??0,0);
    const userText=req.input.filter(item=>item.role==='user').flatMap(item=>item.content).at(-1).text;
    assert.deepEqual(JSON.parse(userText),{draft});
    assert.ok(JSON.stringify(req).includes('文字编辑'),'Missing instructions');
    if(saved.structuredContent.values.effort) assert.equal(req.reasoning.effort,'high');
    console.log('Manual skill, no hooks, model selection and tool-free request verified',req.model);
  });
} finally {
  server.closeAllConnections();
  server.close();
  if (path.resolve(path.dirname(profile)) === path.resolve(tmpdir()) && path.basename(profile).startsWith('prompt-enhancer-codex-')) {
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 }); } catch { console.error(`Could not clean the temporary profile: ${profile}`); }
  }
}
