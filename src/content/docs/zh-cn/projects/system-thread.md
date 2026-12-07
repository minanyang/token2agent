---
# Generated from src/content/docs/projects/system-thread.md by scripts/zh-cn.mjs. Do not edit.
title: 系统项目（A6–A19）
head:
  - tag: title
    content: AI agent 实践项目：从 API 到上线（A6–A19）｜Token2Agent
description: 选一个你在意的应用，从 S6 接入 LLM API 一路做到 S19 常驻 agent：每一章帮它长出一种能力，最后完成一个可上线、可评估的 AI agent 项目。
sidebar:
  order: 2
---

系统项目横跨 Part II 到 Part VI（S6–S19），每章在同一个应用增加能力，累积成完整系统（代号见[代号说明](/zh-cn/guide/how-to-use/#代号怎么读)）。例如 S9 检索与 RAG 的检索结果有误时，可以用 S8 Evals 方法论创建的评估集检查；S10 工具与 MCP 加入的工具，则会在 S16 安全与治理接受攻击测试。

系统项目属于**进阶题**。只做各章必做题，也能完成到 S19 真实 agent 系统与毕业专题。该章的 A19 毕业专题仍是进阶题，需要前面 A6–A18 累积的系统。

## 选一个主题

在 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) 的 A6 流式聊天与 trace 选定主题。要练到后面各章的内容，主题最好符合这些条件：

- **有自己的文档或数据**，而且不是公开网络上随手可得的（→ S9 检索与 RAG、🔒 间接 injection）
- **有一些可以「做事」的动作**，例如创建、修改、寄送（→ S10 工具与 MCP、S12 Agent loop 与 harness、S16 安全与治理）
- **至少可以有 2–3 位用户**（→ S13 Memory 与个性化、S18 部署与架构的多租户部署）
- **你自己会实际用它**，这样才会累积真实的 trace 与反馈（→ [S8 Evals 方法论](/zh-cn/stages/s08-evals/)、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)）

| 主题示例 | 数据 | 动作 | 用户 |
|---|---|---|---|
| **笔记助理**（这份路线默认的示例） | 你的笔记、PDF、剪藏的网页 | 创建笔记、整理标签、抓取网页、写信草稿 | 你和家人或同事 |
| 团队知识库问答 | 内部文档、会议记录 | 创建工单、更新文档 | 团队成员 |
| 个人财务助理 | 对账单、收据 | 分类、创建预算、提醒 | 你和家人 |
| 开发者助理 | 你的 repo、issue、文档 | 开 issue、草拟 PR 说明 | 你和协作者 |

每一题都会写成「你的系统」，并附一行「以笔记助理为例：……」。不知道选什么，就用笔记助理。

## 技术栈

系统项目不限语言。可以用 TypeScript（例如 Vercel AI SDK）写应用，搭配工具较多的 Python 做评估与 RAG 实验，也可以全程只用其中一种。每题提示都会列出两种语言的参考工具。

不写前端也能走到 A16 安全攻防与治理：从 A6 流式聊天与 trace 到 A16 的界面都可以用 Gradio、Chainlit、Streamlit 或 CLI，流式、停止与反馈的验收标准不变（做法见 [A6 流式聊天与 trace 的提示](/zh-cn/stages/s06-llm-api/#进阶系统项目-a6开始你的系统)）。S17 产品与 AI UX 的必做题也有不写前端的版本；只有 A17 完整前端这一题需要真正的前端，那一题的提示有入门建议。后端或数据工程师可以先看[怎么使用这份路线](/zh-cn/guide/how-to-use/#谁适合)里的建议。

## 每一章长出什么

| 步骤 | 章 | 你的系统长出什么 |
|---|---|---|
| A6 流式聊天与 trace | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) | 流式聊天界面（网页、Gradio、Chainlit、Streamlit 或 CLI 都可以）、每次调用都有 trace 与成本记录、反馈按钮、可切换云端与本地模型；每个请求带用户 ID（配置文件或 header，不做登录） |
| A7 structured output 与 workflow | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) | 稳定的 structured output 与一个固定 workflow；prompt 有版本 |
| A8 错误分析与 golden set | [S8 Evals 方法论](/zh-cn/stages/s08-evals/) | 从真实 trace 做错误分析，长出 golden set 与经人工校准的 judge |
| A9 附引用的 RAG | [S9 检索与 RAG](/zh-cn/stages/s09-rag/) | RAG 加引用；检索与生成分开评估；依用户 ID 过滤检索并测跨用户隔离；🔒 文档内嵌 injection 测试 |
| A10 工具组与 MCP server | [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) | 工具组与带认证的 MCP server；每个工具有风险等级（例如寄信拆成「创建草稿」＝中、「寄出」＝高）；🔒 egress 白名单 |
| A11 context builder | [S11 Context engineering](/zh-cn/stages/s11-context-engineering/) | Context builder：预算、排序、缓存 |
| A12 手写 harness | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) | 手写 harness：权限、hooks、可暂停恢复、人工介入、compaction、skills |
| A13 分层记忆 | [S13 Memory 与个性化](/zh-cn/stages/s13-memory/) | 先备一个 pairwise judge（← S8 Evals 方法论）；分层记忆与个性化；用户可查看与删除记忆；用 A6 流式聊天与 trace 以来就带着的用户 ID 测跨用户隔离；🔒 memory poisoning |
| A14 agent evals 与优化 | [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) | Trajectory eval、模拟用户、prompt 优化、harness ablation；选做 router 蒸馏时再补路由记录 |
| A15 multi-agent 实验 | [S15 Multi-agent](/zh-cn/stages/s15-multi-agent/) | 试做 multi-agent，只有在评估上胜过单一 agent 才保留 |
| A16 安全攻防与治理 | [S16 安全与治理](/zh-cn/stages/s16-security/) | Trifecta 审核、威胁模型、重现并修补一次 injection、guardrail 误报 / 漏报、数据治理说明 |
| A17 完整前端 | [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/) | 完整前端：工具调用呈现、可中断、引用、不确定性（先备逐笔回答的不确定性信号，← S8 Evals 方法论）、反馈 |
| A18 多用户部署 | [S18 部署与架构](/zh-cn/stages/s18-deployment/) | 多用户部署：把 A6 流式聊天与 trace 以来就带着的用户 ID 换成正式身分验证；模型路由、负载测试、eval 把关的发布流程、canary 与回滚演练、成本仪表板 |
| A19 毕业专题 | [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) | 毕业专题（进阶题）：延伸成常驻 agent，并交出完整的工程证据 |

## 与模型项目的桥接

- **A9 附引用的 RAG**：微调 embedding 模型（用到 [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/) 的微调技术）
- **A14 agent evals 与优化（选做桥接）**：从自己的 trace 蒸馏出小型 router 或分类器
- **A18 多用户部署**：自架模型与 API 的比较，拿 [M5 迷你推论服务器](/zh-cn/projects/model-thread/) 的实测数字来对照

## 成本

- 大部分步骤即使用付费 API，每章花费也不高；每题会标出估计，并尽量提供本地模型（Ollama、llama.cpp、MLX）的替代方案。
- 从 A6 流式聊天与 trace 起就记录每次调用的成本，你会随时知道自己花了多少。
