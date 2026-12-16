---
# Generated from src/content/docs/parts/agents.md by scripts/zh-cn.mjs. Do not edit.
title: Part IV Agent 系统
head:
  - tag: title
    content: AI Agent 教学：Agent loop、记忆、评估与 Multi-agent（Part IV）｜Token2Agent
description: Part IV Agent 系统（S12–S15）从手写 agent loop 开始，加上跨 session 的记忆、评估整条执行轨迹的方法，再判断什么时候值得用 multi-agent。四章各解决什么问题，以及笔记助理在这一段长出哪些能力。
---

Part IV Agent 系统（S12–S15）处理从「模型回答问题」到「模型自己决定下一步」需要的零件。[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) 不用框架，手写「模型决定、程序执行、结果回填」的循环，再加上权限、停止条件与错误处理；[S13 Memory 与个性化](/zh-cn/stages/s13-memory/) 让 agent 跨 session 记得该记的事；[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) 同时评估任务结果与整条执行轨迹；[S15 Multi-agent](/zh-cn/stages/s15-multi-agent/) 判断什么任务值得拆给多个 agent。

不是每个需求都需要 agent。[S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) 的原则在这里仍然适用：步骤能事先写死，就用固定的 workflow；只有下一步必须看情况决定时，才让模型在循环里选择。

:::note[这一段]
**前置**：[Part III 知识与工具](/parts/knowledge-tools/)（S9–S11）与 [S8 Evals 方法论](/zh-cn/stages/s08-evals/)。

**衔接**：→ [Part V 产品上线](/parts/production/)（S16–S18）
:::

## 四章各解决什么问题

| 章 | 解决的问题 | 读完讲义能 |
|---|---|---|
| [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) 🔒 | agent 的循环怎么写才安全可靠 | 手写一张 agent loop 的 trace 表：每一轮模型决定什么、harness 做什么、因为哪个停止条件结束 |
| [S13 Memory 与个性化](/zh-cn/stages/s13-memory/) 🔒 | agent 该记住什么、怎么忘 | 把一段对话里的信息分到四类记忆（或判断不记），并指出记忆被污染的路径与至少一道防线 |
| [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) | 怎么评估一个每次结果都不同的 agent | 读一个 benchmark 分数时，说出它可能失准的原因 |
| [S15 Multi-agent](/zh-cn/stages/s15-multi-agent/) | 什么时候值得用多个 agent | 给定一个需求，说出用单一 agent 和多 agent 各自的理由，并判断子任务能不能各自并行完成 |

## 读完这一段要记住的事

- Agent 只是一个循环：模型决定下一步，程序执行，直到完成或该停（S12）。
- 高风险动作一定先问人，这由程序强制，不是写在提示词里（S12）。
- 记忆的每一笔都要追得到出处；用户要求删除，就要真的不再用到（S13）。
- Agent 每次结果不同，同一题要跑好几次；分数上升也要在没参与调整的题目上验证（S14）。
- 默认一个 agent 就够；多个 agent 只有在评估上确实赢过一个时才保留（S15）。

## 笔记助理在这一段长出什么

- **S12**：能自己完成多步骤任务；每个工具在 plan / ask / auto 三种模式下有明确的行为，寄信前一定先问。
- **S13**：记得用户说过的偏好，例如「回答用条列」，不必每周重讲；用户可以要求删除。
- **S14**：同一题跑多次、先看结果再看轨迹，找出最常坏在哪一步。
- **S15**：像分查三个城市这种互不依赖的工作，试着拆给多个 agent，并和一个 agent 比较质量与 token 成本。

## 系统项目做到哪里

这一段的四步是 **A12 手写 harness**、**A13 分层记忆**、**A14 agent evals 与优化**、**A15 multi-agent 实验**。A13 包含 🔒 memory poisoning 的测试；A15 的 multi-agent 设计只有在评估上胜过单一 agent 才保留。每一步长出什么见[系统项目](/zh-cn/projects/system-thread/#每一章长出什么)。
