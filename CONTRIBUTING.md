# 贡献指南

## 报告问题

在 Gitee 仓库提交 Issue 时，请附上操作系统、`node --version`、`codex --version`、插件版本、复现步骤和实际结果。使用可公开的示例草稿，并删去日志中的令牌、账号信息和私有路径。

## 提交改动

1. Fork 仓库，从 `main` 创建分支。
2. 修改后在仓库根目录运行 `npm test`。涉及安装、技能或 MCP 服务时，再运行 `npm run test:codex`。集成测试需要 PATH 中有 Codex，会使用临时配置和本地模拟模型。
3. 提交 Pull Request，说明变更、复现或使用步骤，以及跑过的测试。

发布新版本时，同步更新 `package.json`、`.agents/plugins/marketplace.json` 和 `plugins/prompt-enhancer/.codex-plugin/plugin.json`，补充 `CHANGELOG.md`，并把 README 中的安装版本改为新标签。MCP 服务和 App Server 客户端从插件清单读取版本。完成验证后，在对应提交上创建 `vX.Y.Z` 标签。
