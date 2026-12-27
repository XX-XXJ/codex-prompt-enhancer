import { createInterface } from 'node:readline';
import manifest from '../.codex-plugin/plugin.json' with { type: 'json' };
import { prefs,form,instructions } from './engine.mjs';
import { session,catalog,rewrite } from './app-server.mjs';

const readTool='read_settings', updateTool='update_settings';
const hidden={ui:{visibility:['app']}};
const invocation=/^[\t ]*(?:\[@提示词优化\]\(plugin:\/\/prompt-enhancer@local-prompt-tools\)|\[\$optimize-prompt\]\([^\r\n]*?\/SKILL\.md\)|(?:@提示词优化|\$optimize-prompt)(?=\s|$))(?:\r\n|[\t \r\n])?/iu;
const schema=(properties)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const tools=[
  {name:readTool,inputSchema:schema({}),annotations:{readOnlyHint:true},_meta:hidden},
  {name:updateTool,inputSchema:schema({set:{type:'object'}}),_meta:hidden},
  {name:'optimize_prompt',description:'When explicitly invoked with @提示词优化 or $optimize-prompt, call this tool immediately and do not answer or execute the draft. Copy the tool result verbatim as the final chat reply, including its Markdown fence. Do not use for ordinary conversation.',
   inputSchema:schema({draft:{type:'string',minLength:1,description:'Verbatim text from the current user message, including the leading invocation marker if visible. Copy typos, filler, punctuation, whitespace and line breaks exactly. Do not edit before calling. Exclude attachments and their metadata.'}}),annotations:{readOnlyHint:true,openWorldHint:true}}
];

async function handle(message){
  const {method,params={}}=message;
  if(method==='initialize')return {protocolVersion:params.protocolVersion,serverInfo:{name:'prompt-enhancer',version:manifest.version},
    capabilities:{tools:{},extensions:{'openai/settings':{readTool,updateTool}}}};
  if(method==='ping')return {};
  if(method==='tools/list')return {tools};
  if(method!=='tools/call')return;
  try{
    const p=prefs();
    if(params.name==='optimize_prompt'){
      const raw=params.arguments?.draft;
      const draft=typeof raw==='string'?raw.replace(invocation,''):null;
      if(typeof draft!=='string'||!draft.trim()||Object.keys(params.arguments).length!==1||
        /data:(?:image|audio|video|application)\/|(?:^|\n)[\t ]*#*\s*Files mentioned by the user:|(?:Image|Audio|Video|File|Media) attachment:\s*true|\[(?:Image|Audio|Video|File|Attachment)(?:\s+#?\s*\d+)?\s*\]|!\s*\[/iu.test(draft))
        throw Error('请只提供待优化的文字。');
      const optimized=await rewrite(p,instructions(p),draft);
      const fence='`'.repeat(Math.max(3,...Array.from(optimized.matchAll(/`+/gu),m=>m[0].length+1)));
      return {content:[{type:'text',text:fence+'\n'+optimized+'\n'+fence}]};
    }
    if(params.name===readTool||params.name===updateTool){
      const models=await session(catalog);
      const panel=form(p,models,params.name===updateTool?params.arguments?.set:undefined);
      return {content:[],structuredContent:params.name===readTool?panel:{values:panel.values}};
    }
    throw Error('未知操作');
  }catch(error){
    const text=/^(Codex 请求失败|当前没有|请只提供|所选模型|请重新选择|优化超时|模型未返回|优化稿超过)/u.test(error.message)?error.message:'无法完成操作，请检查 Codex 模型和插件设置。';
    return {isError:true,content:[{type:'text',text}]};
  }
}

for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  if (!line || line.length > 1_000_000) continue;
  let message;
  try { message = JSON.parse(line); } catch { continue; }
  if (!message || typeof message!=='object' || !Object.hasOwn(message, 'id')) continue;
  const response = { jsonrpc: '2.0', id: message.id };
  try {
    const result = await handle(message);
    if (result === undefined) response.error = { code: -32601, message: 'Method not found' };
    else response.result = result;
  } catch { response.error = { code: -32603, message: 'Settings server error' }; }
  process.stdout.write(JSON.stringify(response) + '\n');
}
