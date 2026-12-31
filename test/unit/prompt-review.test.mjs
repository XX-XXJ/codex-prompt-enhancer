import assert from 'node:assert/strict';
import test from 'node:test';
import { formatReview, reviewPrompt } from '../../plugins/prompt-enhancer/scripts/prompt-review.mjs';

const fields = {
  original: '检查 `src/api.ts`。\n未经我同意，不要修改文件。',
  candidate: '检查 src/client.ts，并修复问题。',
};
const finding = {
  originalExcerpt: '未经我同意，不要修改文件。',
  candidateExcerpt: '并修复问题',
  problem: '优化稿把只读检查扩大为修复。',
  feedback: '恢复先获得用户同意再修改文件的约束。',
};

test('review includes verified text evidence and copyable feedback', () => {
  const output = '```json\n'+JSON.stringify({ verdict: 'revise', findings: [finding] })+'\n```';
  const report = formatReview(output, fields);
  assert.match(report, /^## 建议修订/u);
  assert.match(report, /原稿 ` 未经我同意，不要修改文件。 `/u);
  assert.match(report, /优化稿 ` 并修复问题 `/u);
  assert.match(report, /恢复原稿中的文字 "src\/api\.ts"/u);
  assert.match(report, /恢复先获得用户同意再修改文件的约束/u);
  assert.equal(report.match(/恢复原稿中的文字/g)?.length, 1);
});

test('local literal differences can produce revision feedback even when the model says keep', () => {
  const report = formatReview('{"verdict":"keep","findings":[]}',fields);
  assert.match(report, /^## 建议修订/u);
  assert.match(report, /恢复原稿中的文字 "src\/api\.ts"/u);
});

test('a faithful rewrite can be kept and identical inputs skip the model call', async () => {
  const same = { original: fields.original, candidate: fields.original };
  const equivalent = { ...same, candidate: '未经我同意，不要修改文件。检查 src/api.ts。' };
  const kept = formatReview('{"verdict":"keep","findings":[]}',equivalent);
  assert.match(kept, /^## 保留优化稿/u);
  assert.doesNotMatch(kept, /可用于 \$iterate-prompt 的反馈/u);
  assert.match(formatReview('{"verdict":"uncertain","findings":[]}',equivalent), /建议人工复核/u);
  assert.match(await reviewPrompt(undefined,same), /两份提示词逐字相同/u);
});

test('review rejects unsupported evidence and inconsistent verdicts', () => {
  const hallucination = { ...finding, originalExcerpt: '绝对禁止修改文件。' };
  assert.throws(
    () => formatReview(JSON.stringify({ verdict: 'revise', findings: [hallucination] }),fields),
    /引文无法/u,
  );
  for (const report of [
    { verdict: 'keep', findings: [finding] },
    { verdict: 'revise', findings: [] },
    { verdict: ['keep'], findings: [] },
    { verdict: 'revise', findings: [{...finding,feedback:''}] },
  ]) assert.throws(() => formatReview(JSON.stringify(report),fields), /格式无效/u);
});

test('review displays an omission with evidence from only the original', () => {
  const omission = {
    originalExcerpt: finding.originalExcerpt,
    candidateExcerpt: '',
    problem: '优化稿漏掉了修改文件的前提。',
    feedback: finding.feedback,
  };
  const report = formatReview(JSON.stringify({ verdict: 'revise', findings: [omission] }), {
    original: fields.original,
    candidate: '检查 src/api.ts。',
  });
  assert.match(report, /优化稿无对应片段/u);
  assert.match(report, /恢复先获得用户同意再修改文件的约束/u);
});
