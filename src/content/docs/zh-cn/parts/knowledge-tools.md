---
# Generated from src/content/docs/parts/knowledge-tools.md by scripts/zh-cn.mjs. Do not edit.
title: Part III 知识与工具
head:
  - tag: title
    content: RAG、MCP 与 Context Engineering 入门（Part III）｜Token2Agent
description: Part III 知识与工具（S9–S11）让模型读得到你的数据、能调用工具做事，并决定每次调用该放什么进 context。三章各解决什么问题、两个安全检查点，以及笔记助理在这一段长出哪些能力。
---

Part III 知识与工具（S9–S11）处理模型本身做不到的两件事：读到它没学过的数据，以及实际动手做事。[S9 检索与 RAG](/zh-cn/stages/s09-rag/) 让模型根据你的文档回答并附上来源；[S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) 让模型能调用工具，并用 MCP 把工具接到不同应用；[S11 Context engineering](/zh-cn/stages/s11-context-engineering/) 决定每次调用该放哪些内容、各放多少、怎么排序。

这一段也是安全问题开始出现的地方。系统一旦会读别人写的文档、会调用有副作用的工具，文档里藏的文字就可能被当成指令执行。S9 和 S10 各有一个 🔒 安全检查点。

:::note[这一段]
**前置**：[Part II 应用基础](/parts/applications/)（S6–S8），特别是 [S8 Evals 方法论](/zh-cn/stages/s08-evals/)：这一段的每个改动都要用它判断有没有变好。

**衔接**：→ [Part IV Agent 系统](/parts/agents/)（S12–S15）
:::

## 三章各解决什么问题

| 章 | 解决的问题 | 读完讲义能 |
|---|---|---|
| [S9 检索与 RAG](/zh-cn/stages/s09-rag/) 🔒 | 模型怎么根据你的文档回答 | 手算 cosine similarity、top-k、Recall@k 与 MRR，并判断一个需求该用 long context、RAG 还是微调 |
| [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) 🔒 | 模型怎么动手做事 | 画出一次工具调用的来回，说明 MCP 的 host / client / server 各负责哪一段，并为每个工具标出风险等级 |
| [S11 Context engineering](/zh-cn/stages/s11-context-engineering/) | 每次调用该放什么进去 | 列出一次调用的 context 有哪几部分、依什么顺序排，并说出超出预算时先砍哪一块 |

## 读完这一段要记住的事

- RAG 答错时要分开查：是没找到对的段落，还是找到了却没用好（S9）。
- 模型只说要用哪个工具、填什么参数，真正执行的永远是程序（S10）。
- 需要人确认的动作，要由程序挡下，不能只靠提示词（S10）。
- 放越多不一定越好：context 太长会漏看、被干扰，而且不会报错（S11）。

## 笔记助理在这一段长出什么

- **S9**：不再每次塞入最近的笔记，而是只放和问题相关的几段，回答时附上来源。
- **S10**：能搜索、创建笔记、剪藏网页和写信件草稿；寄信前一定先问用户。
- **S11**：为系统提示词、工具定义、检索结果和对话历史各编预算，并把不变的内容排在前面，用上 prompt caching。

## 系统项目做到哪里

这一段的三步是 **A9 附引用的 RAG**、**A10 工具组与 MCP server**、**A11 context builder**。A9 和 A10 也包含两个 🔒 检查：文档内嵌 injection 的测试，以及工具对外连接的白名单。每一步长出什么见[系统项目](/zh-cn/projects/system-thread/#每一章长出什么)。
