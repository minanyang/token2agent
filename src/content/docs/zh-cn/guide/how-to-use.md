---
# Generated from src/content/docs/guide/how-to-use.md by scripts/zh-cn.mjs. Do not edit.
title: 怎么使用这份路线
head:
  - tag: title
    content: AI/LLM 学习路线怎么读？使用说明｜Token2Agent
description: 这份 AI/LLM 学习路线怎么用：选应用路线还是完整路线、浅显与深入两种读法、每一章的结构、实践题怎么做，以及示例学习计划。
sidebar:
  order: 1
---

各章讲义都能独立阅读，不必先打开外部链接。想深入时，再看章末的「延伸阅读」。那里挑选了大学课程、教材、业界指南，以及繁中与简中社区教材；全部 300 多笔来源见[来源清单](/zh-cn/reference/sources/)。

## 先选路线

| 你的目标 | 路线 |
|---|---|
| 把 LLM 接进产品、做出 AI 应用或 agent（**多数人**） | [应用路线](/zh-cn/guide/app-first/)：S0 AI 系统概观 → 模型速成 → Part II 到 Part VI（S6–S19） |
| 也想懂模型内部怎么运作，或要训练模型、做推论基础设施 | 完整路线：从 S0 AI 系统概观依次走到 S19 真实 agent 系统与毕业专题 |
| 先看懂 AI 系统在做什么，暂时不写程序 | **理解路线**：[S0 AI 系统概观](/zh-cn/stages/s00-big-picture/) → [模型速成的「现在要懂的四件事」](/zh-cn/guide/app-first/#现在要懂的四件事) → Part II 到 Part VI（S6–S19），用浅显模式读讲义，做「先试一下」与自我检查 |

应用路线使用现成模型做产品，对应业界的 AI 工程师工作。完整路线再加入模型训练与改造，适合想往 ML 工程师或研究方向走的人。

前两条是要写程序的**实践路线**，需要懂变量、函数、循环，会调用 HTTP API，并看得懂 JSON。第三条**理解路线**则不需要程序背景，读讲义、做「先试一下」与自我检查即可。之后想动手，再接着做必做题。不熟的词可以先查[术语表的常用词速查](/zh-cn/reference/glossary/#常用词速查)。

Part I 模型原理（S1–S5）用到较多数学，属于选修。走应用路线，可以直接完成 Part II 到 Part VI（S6–S19）。后面章节需要模型知识时，会先连回[模型速成](/zh-cn/guide/app-first/#模型速成)，再以「深入：S2 Transformer 与 decoding」这类标记指出 Part I 的对应章节。不确定怎么选，就先走应用路线，需要理解原理时再回头读。

## 代号怎么读

章和进阶题都用一个字母加数字当代号：

| 代号 | 意思 |
|---|---|
| S | 第几章（S0–S19，共 20 章） |
| A | 系统项目的一步，数字等于章号，A6 是 S6 的进阶题；系统项目从 S6 才开始，所以没有 A1–A5 |
| M | 模型项目的一步，M1 是 S1 的进阶题，依此类推（M1–M5） |
| Part | 由几章组成的一大段，例如 Part I 是 S1–S5（选修的模型原理） |

S6–S19 这种写法指一段范围。

**必做题**用来验证各章的核心概念，构成主线。**进阶题**是选做的长期项目，分为系统项目与模型项目。详见[每一章的结构](#每一章的结构)。

内文提到单一章或单一步时，写成「代号＋名称」，例如「S6 LLM API 与应用基本功」「A10 工具组与 MCP server」；一段范围会写出 Part 名称或线名，例如「Part I 模型原理（S1–S5）」「系统项目 A6–A18」。

## 两种读法

页面顶部的开关可以切换阅读模式，选择会记住，每一页都套用：

- **浅显**（默认）：只显示主线。每一章的主线都从「为什么需要」讲起，用一个例子一步步走完（从 S6 LLM API 与应用基本功起都是同一个「笔记助理」），并附有数字的小例子和容易误会的地方。第一次读、没有相关背景的人，读主线就能懂。
- **深入**：另外展开「准备动手做」（实践细节）、「深入一点」（推导与更多机制）、选修主题（○）、进阶题和延伸阅读。已经懂基础、想更进一步的人用这个模式。

浅显模式也能单独展开区块。「准备动手做」「深入一点」直接点标题；选修主题与进阶题则按「展开这一段」。这些操作只展开该段，不会改变全站阅读模式。

## 每一章的结构

| 区块 | 内容 |
|---|---|
| 理解路线重点 | 页面顶部的三句话：不写程序的读者这一章要带走什么；其他工程细节可以先略过 |
| 在做什么 / 学完能 | 这章要回答的问题，以及学完可以检验的能力，先列读完主线就做得到的。每项能力标出由哪里练到：「（必做）」是必做题、「（进阶）」是进阶题、「（讲义与自我检查）」是靠讲义与自我检查题确认的能力；同一项能力分两段练时，标成「（必做：…；进阶：…）」 |
| 讲义 | 先看全貌，再用一个例子走完全程。★ 是核心主题，○ 是选修（深入模式才展开），🔒 是安全检查点 |
| 实践 | **先试一下**（约 10 分钟的纸笔小练习，附可收合的答案）、**必做题**（验证这章的核心概念；不需进阶项目成果，但仍可能沿用前章必做题的数据或程序）与**进阶题**（实践项目的一步，深入模式才展开） |
| 自我检查 | 5–9 题，都能从讲义主线找到答案，至少一题是情境判断；每题附可收合的提示（判断重点、常见错法、回读哪一节） |
| 延伸阅读 | 选读：原始论文、官方文档、跟着写程序的教材、课程与中文资源，每笔注明比讲义多了什么 |

## 设计原则

1. **先看全貌，再分流。** 先在 S0 AI 系统概观看懂整体，再依目标选路线：应用路线直接从 S6 LLM API 与应用基本功往上盖应用、agent、安全与上线；完整路线先走 Part I 模型原理（S1–S5）。
2. **每个概念只「首次教」一次。** 之后的章只会「深化」它，并用「（← S2 Transformer 与 decoding）」标出来源章。完整对照见[概念索引](/zh-cn/reference/concepts/)。
3. **先有系统，才有评估。** 先让应用跑起来、留下 trace，再从真实的失败整理出测试集；不先凭空写测试题。
4. **先手写，框架最后。** agent loop 和 harness 先自己写，理解框架替你做了什么，再比较框架。
5. **由简到繁，有证据才升级。** prompt → RAG → fine-tune；workflow → agent；single-agent → multi-agent。每次升级都要有评估结果佐证。
6. **安全从早期就开始。** S9 检索与 RAG、S10 工具与 MCP、S12 Agent loop 与 harness、S13 Memory 与个性化各有一个 🔒 安全检查点，S16 安全与治理是深入篇。
7. **来源有日期、benchmark 有缺陷。** 这个领域变化很快；文章与课程标出日期或学期，官方文档提醒使用前确认当下版本，每个 benchmark 都附上已知问题。

## 实践题怎么做

- 题目只写**目标、步骤、验收标准、提示**，不附解答。验收标准都有数字，可以自己检查有没有过。
- 不限语言。提示会同时列出 TypeScript 与 Python 的参考工具。需要会基本的编程；还不会的话，先学一门语言的基础（变量、函数、循环、调用 HTTP API），再回来做题。
- 卡住时，先回到提示指出的讲义段落；需要时再看延伸阅读。
- 可以用 AI 写程序工具（例如 Claude Code、Cursor、GitHub Copilot）处理样板与设置，但每题要练的核心部分自己写；把题目整段丢给工具，验收数字过了也学不到东西。提示与自我检查的答案先自己想过再打开。
- 需要付费 API 或 GPU 的题目会标出大概成本，并尽量提供本地模型的替代方案。
- 你的代码放在自己的 repo；这个网站只放题目。
- 数学或统计生疏的话（连锁律、softmax、对数图、标准误、bootstrap、cosine 相似度），先翻[数学补给](/zh-cn/guide/math-refresher/)，每节都附一个能手算的小例子。

### 两个实践项目

- **[系统项目 A6–A19](/zh-cn/projects/system-thread/)**：选一个你在意的应用，每章帮它长出一种能力，最后在 S19 真实 agent 系统与毕业专题把它完成。应用路线的人做这条。
- **[模型项目 M1–M5](/zh-cn/projects/model-thread/)**：Python，从 autograd 到小模型后训练与推论服务器。对应 Part I 模型原理（S1–S5），走完整路线的人再做。

必做题不需要进阶题的成果，但仍需要各章列出的知识或先前必做题的数据。例如 S14 必做题沿用 S12 必做题的 agent、任务与 grader。只做必做题，也能一路完成到 S19 真实 agent 系统与毕业专题；该章的 A19 毕业专题则是进阶题，需要 A6–A18 累积的系统。

## 示例学习计划：应用路线加上关键的系统项目

如果目标是做出并评估 AI 应用与 agent，可以读应用路线的讲义、做必做题，再挑几步系统项目来实践。已经熟悉的章，先做自我检查，答得出来就继续往下。

| 阶段 | 内容 |
|---|---|
| 1 | [S0 AI 系统概观](/zh-cn/stages/s00-big-picture/)；模型速成；[S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) + A6 流式聊天与 trace；[S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) |
| 2 | [S8 Evals 方法论](/zh-cn/stages/s08-evals/) + A8 错误分析与 golden set；[S9 检索与 RAG](/zh-cn/stages/s09-rag/) + A9 附引用的 RAG |
| 3 | [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) + A10 工具组与 MCP server；[S11 Context engineering](/zh-cn/stages/s11-context-engineering/) + A11 context builder；[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) + A12 手写 harness |
| 4 | [S13 Memory 与个性化](/zh-cn/stages/s13-memory/)；[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)；[S15 Multi-agent](/zh-cn/stages/s15-multi-agent/)；[S16 安全与治理](/zh-cn/stages/s16-security/) |
| 5 | [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/)；[S18 部署与架构](/zh-cn/stages/s18-deployment/)；[S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |

- 系统项目挑四步：A6 流式聊天与 trace（第一个看得到的成果）、A8 错误分析与 golden set（从真实 trace 长出的 eval）、A9 附引用的 RAG、A12 手写 harness。手写 harness 会用到 A10 工具组与 MCP server 做出的工具，以及 A11 context builder，所以 A10、A11 也排进去。A9 附引用的 RAG 里的 embedding 微调会用到微调的概念（模型速成；深入：S4 Post-training 与 reasoning），可以先跳过。
- 有余力时，下一个最值得做的是 A14 agent evals 与优化。先做 trajectory eval、模拟用户、prompt 优化与 harness ablation；router 蒸馏是选做桥接，只有选做时才需要第 0 步的路由记录（← A7 structured output 与 workflow）。
- 做完这份计划，你会有一个 RAG、工具、harness 都有 eval 数字佐证的系统。

## 谁适合

- 想从「会调用 API」走到「能设计、评估、上线 agent 系统」的工程师。
- 没有机器学习背景，想看懂 AI 系统怎么运作的人：从 S0 AI 系统概观开始，用浅显模式读讲义。
- 想系统性理解 LLM 原理，而不只是追新工具的人：走完整路线，用深入模式读 Part I。
- 前端工程师可以从 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) 或 [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/) 切入，这两章最贴近前端经验。学完 S6 后可以提早做 S17 的必做题，但要先读 S17 的工具状态、核准与取消机制；它使用假后端，不需要先完成 A6–A16 系统项目。
- 后端或数据工程师：S6 LLM API 与应用基本功、S8 Evals 方法论、S9 检索与 RAG、S18 部署与架构最贴近你的经验，可以走快一点。系统项目 A6–A16 都不必写前端，界面用 Gradio、Chainlit、Streamlit 或 CLI 即可，流式、停止与反馈的验收标准相同（做法见 [A6 流式聊天与 trace 的提示](/zh-cn/stages/s06-llm-api/#进阶系统项目-a6开始你的系统)）。S17 产品与 AI UX 的必做题有「不写前端的版本」，见 [S17 必做题](/zh-cn/stages/s17-ai-ux/#必做agent-界面的四个状态问题)；只有 A17 完整前端要真的写前端。数学与统计熟的话，[数学补给](/zh-cn/guide/math-refresher/)可以略过，S8 Evals 方法论的[统计进阶](/zh-cn/stages/s08-evals/#-统计进阶样本数规划多重比较标注者一致性校准指标)是写给你的。
