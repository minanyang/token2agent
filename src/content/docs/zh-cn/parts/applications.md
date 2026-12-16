---
# Generated from src/content/docs/parts/applications.md by scripts/zh-cn.mjs. Do not edit.
title: Part II 应用基础
head:
  - tag: title
    content: LLM 应用开发入门：API、Prompt 与 Evals（Part II）｜Token2Agent
description: Part II 应用基础（S6–S8）把一次 LLM API 调用做成稳定、可测试的功能，再用 evals 判断改动是不是真的变好。三章各解决什么问题、读完能做什么，以及笔记助理在这一段长出哪些能力。
---

Part II 应用基础（S6–S8）处理两件事：把 LLM 可靠地接进程序，并且量得出好坏。[S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) 让调用支持流式输出、取消、正确重试，并记下每次的成本；[S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) 让输出符合固定格式，用固定步骤组出可靠的功能；[S8 Evals 方法论](/zh-cn/stages/s08-evals/) 判断改了 prompt 或换了模型之后，系统是不是真的变好。

很多需求做到这一段就能完成。后面每一章也都创建在这三章上：RAG、工具与 agent 的改动，都要用 S8 的方法判断值不值得。

:::note[这一段]
**前置**：[S0 AI 系统概观](/zh-cn/stages/s00-big-picture/)与[模型速成](/zh-cn/guide/app-first/#模型速成)；不需要先读 [Part I 模型原理](/parts/models/)（S1–S5）。

**衔接**：→ [Part III 知识与工具](/parts/knowledge-tools/)（S9–S11）
:::

## 三章各解决什么问题

| 章 | 解决的问题 | 读完讲义能 |
|---|---|---|
| [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) | 怎么把模型可靠地接进程序 | 说明多轮对话的成本为什么会累加、哪些错误该重试，以及怎么用 idempotency key 避免重复执行副作用 |
| [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) | 怎么拿到稳定、可解析的输出 | 把需求写成「系统提示词 + 用户消息」加一份 JSON schema，并从五种 workflow 中选出合适的一种 |
| [S8 Evals 方法论](/zh-cn/stages/s08-evals/) | 怎么知道系统真的变好了 | 从「人工 vs judge」对照表算出 TPR、TNR，并手算通过率的 95% 信赖区间 |

## 读完这一段要记住的事

- 模型不记得上一轮；在 S6 的无状态调用方式下，每次都要带上先前的对话，所以聊越久越贵。
- 让模型照固定字段输出后，程序仍要检查；格式对不代表内容对（S7）。
- 步骤能事先写死，就不需要 agent；先用固定流程把事情做稳（S7）。
- 分数会因题目不同而晃动，两版差距要大过这个晃动才算真的变好（S8）。

## 笔记助理在这一段长出什么

全站以笔记助理为例：它保存用户的 Markdown 笔记，能回答关于笔记的问题、搜索笔记、创建新笔记。

- **S6**：能流式回答、中途取消，遇到 429 / 5xx 会正确重试；每次调用都记下 token 数、成本与延迟。
- **S7**：把指示和笔记内容分开写，用 JSON schema 拿到固定字段的输出；prompt 有版本号。
- **S8**：从它的真实记录归纳出有计数的失败分类，再为每种失败写出过或不过的检查。

## 系统项目做到哪里

系统项目从这一段开始：在 S6 选一个你在意的应用，之后每一章为它增加一种能力。这一段的三步是 **A6 流式聊天与 trace**、**A7 structured output 与 workflow**、**A8 错误分析与 golden set**。系统项目属于进阶题，只做各章必做题也能读完整条路线；每一步长出什么见[系统项目](/zh-cn/projects/system-thread/#每一章长出什么)。
