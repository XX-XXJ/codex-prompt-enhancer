# Contributing

## Report an issue

Include your operating system, plugin version, output from `node --version` and `codex --version`, steps to reproduce, and the result you expected. Use a prompt you can share publicly and redact credentials, account details, and private paths from logs.

## Test a change

1. Branch from `main`.
2. Run `npm test`. If you change the plugin, installation, or MCP layer, also run `npm run test:codex` with Codex on your PATH. The integration test uses a temporary profile and a local mock model.
3. In the pull request, describe the behavior change and the tests you ran.

To compare rewrite rules on a real model, run `npm run --silent eval:prompts` or `node test/evaluation/rewrite-ab.mjs --model MODEL_ID --effort low`. The runner sends five synthetic drafts twice each, holding the model, reasoning effort, and length settings fixed while comparing v1.0.1 rules with the working copy. The JSON report includes outputs, timings, literal checks, and hints for manual review.

## Prepare a release

Update the versions in `package.json`, `.agents/plugins/marketplace.json`, and `plugins/prompt-enhancer/.codex-plugin/plugin.json` together. Update [CHANGELOG.md](CHANGELOG.md), test the release commit, and tag it as `vX.Y.Z`.

Create an installable ZIP from the tag with `git archive --format=zip --prefix=codex-prompt-enhancer-X.Y.Z/ -o codex-prompt-enhancer-vX.Y.Z.zip vX.Y.Z`. Extract it and run the installation and integration checks before attaching it to the GitHub Release.
