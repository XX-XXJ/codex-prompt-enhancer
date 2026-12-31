# Codex 提示词优化

Codex 提示词优化是一款按需改写、评估和修订提示词草稿的 Codex 插件，灵感来自开源项目 [Prompt Optimizer](https://github.com/linshenkx/prompt-optimizer)。

[English](README.md) · 简体中文 · [最新版本](../../releases/latest) · [版本记录](CHANGELOG.md)

## 快速开始

1. 安装 Node.js 22 或更新版本，以及支持插件和 `isolatedDynamicTools` 的 Codex。运行 `node --version` 和 `codex --version` 确认环境。
2. 从 [Releases](../../releases/latest) 下载并解压 ZIP，在包含 `.agents/` 和 `plugins/` 的目录中打开终端。
3. Windows 用户在 PowerShell 中运行 `./install.ps1`。也可使用 Codex CLI 安装：

   ```sh
   codex plugin marketplace add .
   codex plugin add prompt-enhancer@local-prompt-tools
   ```

4. 如果 Codex 桌面端已经打开，安装后重启。在输入框键入 `$`，选择「优化提示词」，在调用标记后粘贴草稿。

### 示例

| 草稿 | 标准模式的输出示例 |
| --- | --- |
| 帮我看看 `src/api.ts` 的错误处理，先别改文件，给我列一下问题。 | 检查 `src/api.ts` 中的错误处理。只读检查，不修改文件。以列表交付发现的问题。 |

插件返回可复制的提示词。模型把草稿当作待编辑文字，改写后由用户决定何时执行。

## 功能

| 技能 | 用途 |
| --- | --- |
| `$optimize-prompt` | 清理草稿、整理要求或生成开发规格提示词。在设置中选择编辑模式。桌面端也可以使用 `@提示词优化`。 |
| `$iterate-prompt` | 按反馈修订上一版提示词，也可以逐字定位一处并精确替换，原样保留其余内容。 |
| `$review-prompt` | 比较原稿和优化稿里的意图、范围、权限、条件与交付要求。报告会核对引文并给出可交给 `$iterate-prompt` 的反馈。 |

插件提供基础、轻量、标准、专家和一键发布五种模式。专家模式和一键发布会标记影响执行的待确认条件。首次改写会检查可识别的变量占位符、路径、长命令选项和反引号内容是否保留。

### 按反馈修订

```text
$iterate-prompt
上一版：
检查 src/api.ts。不要修改文件，交付检查清单。

反馈：
只检查网络异常，并用 Markdown 表格交付。
```

精确替换时，提供「上一版」「原文片段」和「替换为」。原文片段必须只出现一次。明确留空「替换为」即可删除该片段。

### 评估改写

```text
$review-prompt
原稿：
检查 src/api.ts。未经我同意不要修改文件。

优化稿：
检查 src/api.ts 并立即修复错误。
```

报告会建议保留、修订或人工复核。需要修订时，把报告中的反馈和优化稿一起提交给修订技能。

## 设置与数据

在 Codex 桌面端的「插件 → 提示词优化 → 设置」中，可调整模型、思考强度、编辑模式、模板、超时和长度上限。设置文件位于 Codex 配置目录下的 `plugins/data/prompt-enhancer/manual-v2.json`。

优化、评估和自然语言修订会将本次调用中的文字提交给当前配置的 Codex 模型。请求使用没有工作环境和工具的临时线程。精确替换和相同文本的对比在本机完成。

## 升级或卸载

从不同目录安装新版时，先移除旧插件和本地市场。Windows 用户可以运行 `./uninstall.ps1`，也可以使用 Codex CLI：

```sh
codex plugin remove prompt-enhancer@local-prompt-tools
codex plugin marketplace remove local-prompt-tools
```

卸载会保留已有设置。升级时，从新版所在目录重新安装。

## 开发

`.agents/plugins/` 保存 Codex 市场清单，`plugins/prompt-enhancer/` 保存插件代码与技能。单元测试和 Codex 集成测试分别位于 `test/unit/` 与 `test/integration/`。真实模型 A/B 评测入口位于 `test/evaluation/`。

运行 `npm test` 执行单元测试，运行 `npm run test:codex` 执行集成测试。评测和发布步骤见[贡献指南](CONTRIBUTING.md)。

## 许可证

[MIT](LICENSE)
