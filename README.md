# Codex 提示词优化

显式调用后，把当前消息中的草稿整理成可直接复制的提示词。适合在发送前理清目标、约束和交付物。

| 草稿 | 标准模式的输出示例 |
| --- | --- |
| 帮我看看这个项目怎么装，最好写一下 Windows 下要敲的命令，缺啥也说下。 | 为此项目编写 Windows 安装指南，列出前置依赖、安装命令和验证步骤。遇到无法确认的条件时，标记为待确认。 |

## 安装 v1.0.1

需要 Node.js 22 或更新版本，以及支持插件和 `isolatedDynamicTools` 的 Codex。请确认 `node --version` 和 `codex --version` 在终端中可执行。

从 Gitee 仓库下载 `v1.0.1` 标签对应的源码并解压，在包含 `.agents/` 和 `plugins/` 的仓库根目录打开终端。也可以复制仓库的 HTTPS 克隆地址，用 `git clone --branch v1.0.1` 加上该地址取得源码。

**Windows PowerShell**

```powershell
./install.ps1
```

**Codex CLI**

```sh
codex plugin marketplace add .
codex plugin add prompt-enhancer@local-prompt-tools
```

如果 Codex 桌面端已经打开，安装后重启应用。在侧栏的「插件」中查找「提示词优化」，确认插件已启用。

## 使用

1. 在 Codex 输入框键入 `@`，选择「提示词优化」，或键入 `$`，选择「优化提示词」。
2. 在调用标记后写入或粘贴文字草稿，再发送消息。
3. 复制返回的 Markdown 代码块，将优化稿用于下一轮对话或其他工具。

普通消息不会触发插件。插件只处理本次提交的文字，草稿里的任务会保留为提示词内容，模型不会执行它们。「一键发布」模式生成供开发者使用的规格提示词。

## 设置与数据

在「插件 → 提示词优化 → 设置」中，可调整优化模式、模板、模型、思考强度、超时、回复词元目标和文字上限。切换模式会重置时间和长度档位，各模式分别保留模板。模式与参数设计参考 DSH 3.5.2。

每次优化通过本机 Codex 向当前配置的模型服务提交草稿和编辑规则，会多产生一次模型请求。临时请求不携带工作环境和工具，插件不读取项目文件、聊天历史或网页。设置保存在当前 Codex 配置目录下的 `plugins/data/prompt-enhancer/manual-v2.json`。

## 卸载

Windows PowerShell 用户可以在仓库根目录运行 `./uninstall.ps1`，也可以运行以下 Codex 命令。

```sh
codex plugin remove prompt-enhancer@local-prompt-tools
codex plugin marketplace remove local-prompt-tools
```

卸载会保留设置文件。如需一并清除设置，请同时删除当前 Codex 配置目录下的 `plugins/data/prompt-enhancer/`。

## 开发

- `.agents/plugins/marketplace.json` 注册插件目录。
- `plugins/prompt-enhancer/` 包含插件清单、技能和 MCP 服务。
- `test/` 包含行为测试及使用本地模拟模型的 Codex 集成测试。

参见[贡献指南](CONTRIBUTING.md)和[版本记录](CHANGELOG.md)。项目采用 [MIT 许可证](LICENSE)。
