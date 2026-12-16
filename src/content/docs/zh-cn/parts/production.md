---
# Generated from src/content/docs/parts/production.md by scripts/zh-cn.mjs. Do not edit.
title: Part V 产品上线
head:
  - tag: title
    content: AI 应用上线：安全、AI UX 与部署（Part V）｜Token2Agent
description: Part V 产品上线（S16–S18）处理 demo 给真实用户用之前还缺的部分：挡住 prompt injection 的架构、让人敢用也能拦下 AI 的界面，以及多人使用时的隔离、成本与发布流程。
---

Part V 产品上线（S16–S18）处理 demo 做出来之后、给真实用户用之前还缺的部分。[S16 安全与治理](/zh-cn/stages/s16-security/) 说明 agent 什么时候会被读到的文字劫持，以及为什么要靠架构限制而不是检测来挡；[S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/) 做出用户看得懂、拦得下、也能纠正的界面；[S18 部署与架构](/zh-cn/stages/s18-deployment/) 处理多人使用时的数据隔离、成本、容量与发布流程。

这一段会反复用到前面的成果：S9 检索与 RAG、S10 工具与 MCP、S13 Memory 与个性化的 🔒 检查点在 S16 一起复习，S14 Agent evals、数据与优化创建的 evals 与 trace 则是 S16 测量防御、S18 把关发布的工具。

:::note[这一段]
**前置**：[Part IV Agent 系统](/parts/agents/)（S12–S15），特别是 [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) 和 [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)。S17 产品与 AI UX 是例外：学完 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) 就可以提早做它的必做题，细节见该章开头。

**衔接**：→ [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/)
:::

## 三章各解决什么问题

| 章 | 解决的问题 | 读完讲义能 |
|---|---|---|
| [S16 安全与治理](/zh-cn/stages/s16-security/) | agent 什么时候会被劫持、怎么限制伤害 | 看一条 agent 流程，指出它是否具备 lethal trifecta 的三个条件，并说明为什么检测型防御不能当安全保证 |
| [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/) | 怎样的界面让人敢用 AI | 判断一个需求该不该用 AI，并画出一次 agent 执行的画面流程（流式、工具状态、停止、确认、引用） |
| [S18 部署与架构](/zh-cn/stages/s18-deployment/) | 从 demo 走到给多人用还缺什么 | 追一个请求走过 gateway 的每一关，并用单价与用量算出月成本 |

## 读完这一段要记住的事

- agent 同时能读外来内容、碰私人数据、往外送数据时，一段文字就能劫持它（S16）。
- 有效的是架构限制，例如收件人先定好，读到什么都改不了（S16）。
- 确认只留给收不回的动作；问太多，用户就会不看直接按（S17）。
- 改 prompt 也算上线：先过评测、先给少数人用，出事能马上退回（S18）。

## 笔记助理在这一段长出什么

- **S16**：收件人事先定好，读到的笔记或网页再怎么写，都改不了信要寄给谁。
- **S17**：用户随时看得到它在做什么，也能按停止；寄信寄到一半被停止时，先查证寄了没，才告诉用户结果。
- **S18**：开放给 100 人使用：每位用户的数据与额度由程序隔开，简单问题交给便宜的小模型，prompt 改动先过评测再发布。

## 系统项目做到哪里

这一段的三步是 **A16 安全攻防与治理**、**A17 完整前端**、**A18 多用户部署**。做完 A18，你的系统已经能给多人使用；[S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) 再把它延伸成常驻 agent，完成毕业专题。每一步长出什么见[系统项目](/zh-cn/projects/system-thread/#每一章长出什么)。
