# Codex Prompt Enhancer

Codex Prompt Enhancer is a Codex plugin that rewrites, reviews, and revises prompt drafts on demand, inspired by the open-source [Prompt Optimizer](https://github.com/linshenkx/prompt-optimizer).

English · [简体中文](README.zh-CN.md) · [Latest release](../../releases/latest) · [Changelog](CHANGELOG.md)

## Quick start

1. Install Node.js 22 or later and a Codex build with plugin and `isolatedDynamicTools` support. Check `node --version` and `codex --version`.
2. Download and extract the ZIP from [Releases](../../releases/latest). Open a terminal in the directory that contains `.agents/` and `plugins/`.
3. On Windows, run `./install.ps1` in PowerShell. With the Codex CLI, run:

   ```sh
   codex plugin marketplace add .
   codex plugin add prompt-enhancer@local-prompt-tools
   ```

4. Restart Codex Desktop if it was open. Type `$` in the composer and select `optimize-prompt` (「优化提示词」). Paste your draft after the skill mention.

### Example

| Draft | Standard mode output |
| --- | --- |
| Can you check `src/api.ts` for error handling? Please don't change files. Give me a list of issues. | Review error handling in `src/api.ts` without modifying any files. Return a list of the issues you find. |

The plugin returns a copyable prompt. The model treats the draft as text to edit and leaves its task for you to run separately.

## Features

| Skill | Use it to |
| --- | --- |
| `$optimize-prompt` | Clean up a draft, organize requirements, or turn a draft into a development-spec prompt. Select the editing mode in plugin settings. On Desktop, you can also mention `@提示词优化`. |
| `$iterate-prompt` | Revise the previous prompt with feedback, or replace one exact passage while preserving the surrounding text. |
| `$review-prompt` | Compare an original and revised prompt for changes to intent, scope, permissions, conditions, and deliverables. The report checks its quotations against the submitted text and offers feedback for `$iterate-prompt`. |

The five modes are Basic, Light, Standard, Expert, and Publish. Expert and Publish flag unknown prerequisites that affect execution. The first rewrite checks that recognized placeholders, paths, long command options, and inline code survive the edit.

### Revise a prompt

```text
$iterate-prompt
Previous prompt:
Review src/api.ts without modifying files. Return a checklist.

Feedback:
Focus on network errors and put the findings in a Markdown table.
```

For exact replacement, provide `Previous prompt`, `Original excerpt`, and `Replace with`. The excerpt must occur exactly once. An explicitly empty replacement deletes it.

### Review a rewrite

```text
$review-prompt
Original:
Review src/api.ts. Do not modify files without my approval.

Revised:
Review src/api.ts and fix any errors immediately.
```

The report recommends keeping the rewrite, revising it, or reviewing it manually. If a revision is needed, submit the report's feedback together with the revised prompt.

## Settings and data

In Codex Desktop, open **Plugins → 提示词优化 → Settings** to select the model, reasoning effort, editing mode, template, timeout, and length limits. Settings live in `plugins/data/prompt-enhancer/manual-v2.json` under your Codex configuration directory.

Optimization, review, and natural-language revision submit the text in the current invocation to your configured Codex model in a temporary thread with no workspace or tools. Exact replacement and comparison of identical texts run locally.

## Upgrade or uninstall

When installing from a different directory, remove the previous plugin and local marketplace first. Run `./uninstall.ps1` on Windows, or use the Codex CLI:

```sh
codex plugin remove prompt-enhancer@local-prompt-tools
codex plugin marketplace remove local-prompt-tools
```

This preserves stored settings. To upgrade, reinstall from the new release directory.

## Development

```text
.agents/plugins/          Codex marketplace manifest
plugins/prompt-enhancer/  Plugin manifest, MCP service, and skills
test/unit/                Settings, rewrite, review, and replacement tests
test/integration/         Codex integration test with a local mock model
test/evaluation/          Live A/B comparison of rewrite instructions
test/fixtures/            Shared evaluation cases and baseline instructions
```

Run `npm test` for unit tests and `npm run test:codex` for the integration test. See the [contribution guide](CONTRIBUTING.md) for live model evaluation and release instructions.

## License

[MIT](LICENSE)
