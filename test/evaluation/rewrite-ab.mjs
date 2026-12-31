import { parseArgs } from 'node:util';
import { catalog, rewrite, select, session } from '../../plugins/prompt-enhancer/scripts/app-server.mjs';
import { instructions } from '../../plugins/prompt-enhancer/scripts/engine.mjs';
import { validateRewrite } from '../../plugins/prompt-enhancer/scripts/rewrite-guard.mjs';
import { cases } from '../fixtures/rewrite-cases.mjs';
import baselineRules from '../fixtures/rewrite-v1.0.1.json' with { type: 'json' };

const { values } = parseArgs({ options: { model: { type: 'string' }, effort: { type: 'string' } } });
const models = await session(catalog);
const model = select(models, values);
const supportsLow = model.supportedReasoningEfforts.some(item => item.reasoningEffort === 'low');
const effort = values.effort ?? (supportsLow ? 'low' : model.defaultReasoningEffort ?? '');
const settings = { model: model.model, effort, tokens: 2000, limit: 8000, timeout: 60 };

async function run(fixture, rules) {
  const start = performance.now();
  try {
    const { draft, required } = fixture;
    const output = await rewrite(settings, rules, { draft });
    let literalCheck = true;
    try {
      validateRewrite(draft, output);
    } catch {
      literalCheck = false;
    }
    const checks = Object.fromEntries(
      Object.entries(required).map(([label, pattern]) => [label, pattern.test(output)]),
    );
    return { rules, output, literalCheck, checks, elapsedMs: Math.round(performance.now() - start) };
  } catch (error) {
    process.exitCode = 1;
    return { rules, error: error.message, elapsedMs: Math.round(performance.now() - start) };
  }
}

const results = [];
for (const fixture of cases) {
  const { mode, draft, review } = fixture;
  const [baseline, current] = await Promise.all([
    run(fixture, baselineRules[mode]),
    run(fixture, instructions({ ...settings, mode, profiles: {} })),
  ]);
  results.push({ mode, draft, review, baseline, current });
  if (baseline.error && current.error) break;
}

console.log(JSON.stringify({ baselineVersion: 'v1.0.1', settings, results }, null, 2));
