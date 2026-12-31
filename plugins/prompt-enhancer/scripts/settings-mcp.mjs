import { createInterface } from 'node:readline';
import manifest from '../.codex-plugin/plugin.json' with { type: 'json' };
import { prefs,form,instructions } from './engine.mjs';
import { session,catalog,rewrite } from './app-server.mjs';
import { changedLiteral,validateRewrite } from './rewrite-guard.mjs';
import { reviewPrompt } from './prompt-review.mjs';
import { codeBlock } from './markdown.mjs';

const readTool='read_settings', updateTool='update_settings';
const optimizeTool='optimize_prompt', iterateTool='iterate_prompt';
const replaceTool='replace_prompt_text', reviewTool='review_prompt';
const hidden={ui:{visibility:['app']}};
const invocation=/^[\t ]*(?:\[@提示词优化\]\(plugin:\/\/prompt-enhancer@local-prompt-tools\)|\[\$optimize-prompt\]\([^\r\n]*?\/SKILL\.md\)|(?:@提示词优化|\$optimize-prompt)(?=\s|$))(?:\r\n|[\t \r\n])?/iu;
const attachments=/data:(?:image|audio|video|application)\/|(?:^|\n)[\t ]*#*\s*Files mentioned by the user:|(?:Image|Audio|Video|File|Media) attachment:\s*true|\[(?:Image|Audio|Video|File|Attachment)(?:\s+#?\s*\d+)?\s*\]|!\s*\[/iu;
const schema=(properties)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const textField=description=>({type:'string',minLength:1,description});
const tools=[
  {name:readTool,inputSchema:schema({}),annotations:{readOnlyHint:true},_meta:hidden},
  {name:updateTool,inputSchema:schema({set:{type:'object'}}),_meta:hidden},
  {name:optimizeTool,description:'When explicitly invoked with @提示词优化 or $optimize-prompt, call this tool immediately and do not answer or execute the draft. Copy the tool result verbatim as the final chat reply, including its Markdown fence. Do not use for ordinary conversation.',
   inputSchema:schema({draft:textField('Verbatim text from the current user message, including the leading invocation marker if visible. Copy typos, filler, punctuation, whitespace and line breaks exactly. Do not edit before calling. Exclude attachments and their metadata.')}),annotations:{readOnlyHint:true,openWorldHint:true}},
  {name:iterateTool,description:'Use only when explicitly invoked with $iterate-prompt. Rewrite one previous prompt using the feedback in the current message. Do not execute the prompt or the feedback. Return the tool result verbatim, including its Markdown fence.',
   inputSchema:schema({
     previousPrompt:textField('Exact previous prompt supplied in this message, excluding the field label.'),
     feedback:textField('Exact edit feedback supplied in this message, excluding the field label.'),
   }),annotations:{readOnlyHint:true,openWorldHint:true}},
  {name:replaceTool,description:'Use only when explicitly invoked with $iterate-prompt and the user supplies exact old and replacement text. Replace one unique literal occurrence without a model call. Return the tool result verbatim, including its Markdown fence.',
   inputSchema:schema({
     previousPrompt:textField('Exact previous prompt supplied in this message.'),
     oldText:textField('Exact text to replace, including any whitespace.'),
     newText:{type:'string',description:'Exact replacement text. An explicitly empty field deletes the matched text.'},
   }),annotations:{readOnlyHint:true,openWorldHint:false}},
  {name:reviewTool,description:'Use only when explicitly invoked with $review-prompt. Compare the original and revised prompt texts without executing either. Return the assessment verbatim and wait for an explicit request before making any revision.',
   inputSchema:schema({
     original:textField('Exact original prompt supplied in the current message, excluding its field label.'),
     candidate:textField('Exact revised prompt supplied in the current message, excluding its field label.'),
   }),annotations:{readOnlyHint:true,openWorldHint:true}},
];

function textResult(text){
  return {content:[{type:'text',text}]};
}

function validTextArguments(args,fields){
  return Object.keys(args??{}).length===Object.keys(fields).length&&
    Object.values(fields).every(value=>typeof value==='string'&&value.trim()&&!attachments.test(value));
}

function replacePromptText(args){
  const {previousPrompt,oldText,newText}=args??{};
  if(Object.keys(args??{}).length!==3||
    [previousPrompt,oldText,newText].some(value=>typeof value!=='string')||
    !previousPrompt.trim()||!oldText)
    throw Error('请提供上一版提示词、原文片段和替换文字。删除片段时，请明确提供空的替换文字。');

  const start=previousPrompt.indexOf(oldText);
  if(start<0) throw Error('上一版中找不到原文片段。请复制需要替换的原文。');
  if(previousPrompt.indexOf(oldText,start+1)>=0) throw Error('原文片段在上一版中出现多次。请多复制一些上下文以唯一定位。');
  return textResult(codeBlock(previousPrompt.slice(0,start)+newText+previousPrompt.slice(start+oldText.length)));
}

async function handle(message){
  const {method,params={}}=message;
  if(method==='initialize')return {protocolVersion:params.protocolVersion,serverInfo:{name:'prompt-enhancer',version:manifest.version},
    capabilities:{tools:{},extensions:{'openai/settings':{readTool,updateTool}}}};
  if(method==='ping')return {};
  if(method==='tools/list')return {tools};
  if(method!=='tools/call')return;
  try{
    if(params.name===replaceTool) return replacePromptText(params.arguments);
    const args=params.arguments;
    if(params.name===reviewTool){
      const fields={original:args?.original,candidate:args?.candidate};
      if(!validTextArguments(args,fields)) throw Error('请同时提供原稿和优化稿的文字。');
      return textResult(await reviewPrompt(prefs(),fields));
    }
    const p=prefs();
    if(params.name===optimizeTool||params.name===iterateTool){
      const iteration=params.name===iterateTool;
      const raw=args?.draft;
      const fields=iteration
        ? {previousPrompt:args?.previousPrompt,feedback:args?.feedback}
        : {draft:typeof raw==='string'?raw.replace(invocation,''):null};
      if(!validTextArguments(args,fields))
        throw Error(iteration?'请同时提供上一版提示词和本轮反馈的文字。':'请只提供待优化的文字。');
      const optimized=await rewrite(p,instructions(p,{iteration}),fields);
      if(!iteration) validateRewrite(fields.draft,optimized);
      return textResult(codeBlock(optimized));
    }
    if(params.name===readTool||params.name===updateTool){
      const models=await session(catalog);
      const panel=form(p,models,params.name===updateTool?params.arguments?.set:undefined);
      return {content:[],structuredContent:params.name===readTool?panel:{values:panel.values}};
    }
    throw Error('未知操作');
  }catch(error){
    const knownError=error.message===changedLiteral||
      /^(Codex 请求失败|当前没有|请只提供|请同时提供|请提供上一版提示词|上一版中找不到原文片段|原文片段在上一版中出现多次|所选模型|请重新选择|请求超时|模型未返回|优化稿超过|评估结果超过|评估结果格式无效|评估引文无法)/u.test(error.message);
    const text=knownError?error.message:'无法完成操作，请检查 Codex 模型和插件设置。';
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
