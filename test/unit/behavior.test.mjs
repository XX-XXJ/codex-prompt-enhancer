import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import { validateRewrite } from '../../plugins/prompt-enhancer/scripts/rewrite-guard.mjs';
import { cases } from '../fixtures/rewrite-cases.mjs';
test('model switch resets effort and templates remain mode-specific',async t=>{
  const dir=mkdtempSync(path.join(tmpdir(),'manual-pe-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  process.env.PROMPT_ENHANCER_DATA=dir;
  const {form,prefs,instructions}=await import('../../plugins/prompt-enhancer/scripts/engine.mjs');
  const models=['a','b'].map(model=>({model,supportedReasoningEfforts:model==='a'?[{reasoningEffort:'high'}]:[]}));
  const save=change=>form(prefs(),models,change);
  save({effort:'high'});
  assert.equal(save({model:'b'}).values.effort,undefined);
  assert.equal(prefs().effort,'');
  save({action:'新建自定义模板'});
  save({text:'保留语气'});
  assert.match(instructions(prefs()),/保留语气/);
  assert.equal(save({mode:'专家模式'}).values.timeout,'60');
  assert.doesNotMatch(instructions(prefs()),/保留语气/);
  assert.equal(save({mode:'基础模式'}).values.text,'保留语气');
  assert.throws(()=>save({model:'unknown'}));
});

test('initial rewriting preserves exact marked content while allowing changes in layout',()=>{
  const windowsPath=String.raw`D:\Work\api\main.ts`;
  const draft='嗯，检查 src/api.ts 和 '+windowsPath+'，不要修改文件，保留 `readConfig`、{{ user }} 和 --mode=read。';
  const rewrite='检查以下文件，禁止修改：\n- src/api.ts\n- '+windowsPath+'\n保留 readConfig、{{ user }} 和 --mode=read。';
  assert.doesNotThrow(()=>validateRewrite(draft,rewrite));

  const changes=[
    ['src/api.ts','src/api.ts.bak'],
    [windowsPath,'D:/Work/api/main.ts'],
    ['readConfig','readConfigV2'],
    ['{{ user }}','{{user}}'],
    ['{{ user }}','{{{ user }}}'],
    ['--mode=read','--mode=write'],
  ];
  for(const [original,changed] of changes){
    assert.throws(()=>validateRewrite(draft,rewrite.replace(original,changed)),/未完整保留/);
  }

  assert.doesNotThrow(()=>validateRewrite('帮我看看 https://example.com/docs/index.html。','请查看 https://example.com/docs/。'));
  assert.doesNotThrow(()=>validateRewrite('请检查 ``D:\\My Project\\api.ts``。','请检查 `D:\\My Project\\api.ts`。'));
  assert.throws(()=>validateRewrite('请检查 ``D:\\My Project\\api.ts``。','请检查 `D:\\My Projects\\api.ts`。'),/未完整保留/);
});

test('mode instructions limit edits and feedback starts from the previous prompt',async()=>{
  const {instructions}=await import('../../plugins/prompt-enhancer/scripts/engine.mjs');
  const settings={profiles:{},tokens:2000,limit:8000};
  const modes={
    base:/保留原有语气、句式和要求顺序/,
    lite:/只澄清能从原文确定的指代/,
    standard:/按目标、约束和交付物组织已有要求/,
    expert:/无法确定的前提标为待确认/,
    publish:/省略无关章节/,
  };
  for(const [mode,rule] of Object.entries(modes)){
    const prompt=instructions({...settings,mode});
    assert.match(prompt,rule);
    assert.match(prompt,/否定、条件、例外与作用范围/);
    assert.match(prompt,/不得虚构事实、新需求、技术前提、权限/);
  }

  const feedbackPrompt=instructions({...settings,mode:'publish'},{iteration:true});
  assert.match(feedbackPrompt,/previousPrompt.*feedback/u);
  assert.match(feedbackPrompt,/只修改反馈明确涉及的内容/);
  assert.match(feedbackPrompt,/允许按反馈明确要求替换或删除/);
  assert.match(feedbackPrompt,/不超过 8000 字/);
  assert.doesNotMatch(feedbackPrompt,modes.publish);
});

test('exact revisions preserve surrounding text and reject ambiguous fragments',()=>{
  const server=fileURLToPath(new URL('../../plugins/prompt-enhancer/scripts/settings-mcp.mjs',import.meta.url));
  const previousPrompt='  不要修改文件。\r\n```text\r\n交付列表\r\n```\r\n  保留 {{ item }}。\r\n![图示](./diagram.svg)\r\n';
  const replacements=[
    {previousPrompt,oldText:'交付列表',newText:'交付表格 $&'},
    {previousPrompt,oldText:'  保留 {{ item }}。\r\n',newText:''},
    {previousPrompt,oldText:'交付文件',newText:'交付表格'},
    {previousPrompt:'aaaa',oldText:'aaa',newText:'b'},
    {previousPrompt,oldText:'',newText:'✗'},
    {previousPrompt,oldText:'交付列表'},
  ];
  const input=replacements.map((args,index)=>JSON.stringify({
    jsonrpc:'2.0',id:index+1,method:'tools/call',
    params:{name:'replace_prompt_text',arguments:args},
  })).join('\n')+'\n';
  const child=spawnSync(process.execPath,[server],{
    input,encoding:'utf8',timeout:5000,
    env:{...process.env,PROMPT_ENHANCER_CODEX:'missing-codex-for-local-test'},
  });
  assert.equal(child.status,0,String(child.error??child.stderr));
  const results=child.stdout.trim().split('\n').map(line=>JSON.parse(line).result);
  assert.equal(results.length,replacements.length);
  assert.equal(results[0].content[0].text,'````\n'+previousPrompt.replace('交付列表',()=> '交付表格 $&')+'\n````');
  assert.equal(results[1].content[0].text,'````\n'+previousPrompt.replace('  保留 {{ item }}。\r\n','')+'\n````');
  for(const [index,error] of [[2,/找不到/],[3,/出现多次/],[4,/请提供/],[5,/请提供/]]){
    assert.equal(results[index].isError,true);
    assert.match(results[index].content[0].text,error);
  }
});

test('rewrite evaluation distinguishes approval before overwrite from confirmation afterward',()=>{
  const fixture=cases.find(item=>item.mode==='publish');
  const check=fixture.required['保留覆盖前确认'];
  assert.match('仅在用户确认后才能覆盖该文件。',check);
  assert.match('覆盖同名文件前，向用户询问是否同意。',check);
  assert.doesNotMatch('覆盖同名文件后，向用户确认。',check);
});

test('rewrite evaluation accepts pending dependencies stated before or after the list',()=>{
  const fixture=cases.find(item=>item.mode==='expert');
  const check=fixture.required['包管理器和版本标为待确认'];
  assert.match('提供 Windows 安装步骤。\n\n待确认：包管理器和版本。确认前不要自行选定。',check);
  assert.match('请提供 Windows 安装步骤。包管理器和版本尚未确认。',check);
  assert.doesNotMatch('包管理器和版本已确认。另有事项待确认。',check);
});
