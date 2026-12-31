---
name: iterate-prompt
description: 显式调用专用。用户选择「按反馈修订提示词」或 $iterate-prompt 时，用本次消息中提供的上一版提示词和反馈生成完整修订稿。
---

用户显式调用后，本轮只修订提示词。只处理本次消息里的文字，忽略附件、文件说明和其他消息。

1. 从本条消息取出上一版提示词（Previous prompt）。如果用户明确提供「原文片段」（Original excerpt）和「替换为」（Replace with）两项，选择精确替换。把三段文字原样填写到 replace_prompt_text 的 previousPrompt、oldText、newText。用户明确留空替换文字时将 newText 填为空字符串。缺少所需段落时，请用户补充。
2. 自然语言反馈使用 iterate_prompt。把上一版正文和反馈分别原样填写到 previousPrompt 和 feedback。反馈涉及替换但用户只提供自然语言时，不推测应逐字匹配的片段。
3. 不作进度说明，不读取文件或链接。只调用一次相应的 prompt_enhancer_settings 工具。去掉技能调用标记和分隔各项的标签，保留正文中的空格、换行、代码围栏和其他标记。
4. 成功时将工具返回的完整 Markdown 代码块原样作为最终回复，含首尾围栏。精确替换报告找不到原文或匹配多处时，原样转达错误。工具不可用或发生其他失败时，只说明无法完成本次修订。下一轮未再调用时不沿用。
