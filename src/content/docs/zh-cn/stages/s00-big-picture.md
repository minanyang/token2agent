---
# Generated from src/content/docs/stages/s00-big-picture.md by scripts/zh-cn.mjs. Do not edit.
title: S0 AI 系统概观
head:
  - tag: title
    content: LLM 入门：大型语言模型与 AI 系统概观（S0）｜Token2Agent
description: LLM 入门教学：认识大型语言模型、token 与 context，用笔记助理看懂 AI 系统怎么运作，再比较单次调用、workflow 与 agent。无前置要求，附纸笔练习与自我检查。
sidebar:
  order: 0
  label: S0 AI 系统概观
next:
  link: /zh-cn/guide/app-first/
  label: 应用路线与模型速成
---

:::note[这一章]
**前置**：无

**衔接**：多数人 → [模型速成](/zh-cn/guide/app-first/#模型速成) → [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)；想懂模型内部 → [S1 神经网络基础](/zh-cn/stages/s01-neural-networks/)（Part I 模型原理，选修的深入路线）

这一章没有进阶题；选做的进阶题从 S1 神经网络基础、S6 LLM API 与应用基本功开始，见〈接下来怎么走〉。
:::

:::tip[理解路线重点]
- AI 产品是模型加上检索、工具、记忆等组件，每个组件补模型的一个缺口。
- 模型只会输出文字；搜索、保存、寄信都是程序替它执行的。
- 下一步能事先决定就用固定流程，决定不了时才值得做 agent。
:::

## 在做什么

大型语言模型（large language model，LLM）根据输入的 context，一次产生一个 token，逐步组成回答。AI 产品会再加上检索、工具、记忆等组件，让模型能使用外部数据、执行动作。这一章从笔记助理出发，说明用户的一句话怎么变成答案，以及单次调用、workflow 和 agent 的差别。

最后会看一个不到 200 行的完整 agent（mini-SWE-agent）。读完后，可以沿[应用路线与模型速成](/zh-cn/guide/app-first/)继续，或直接查看 [S9 检索与 RAG](/zh-cn/stages/s09-rag/)、[S8 Evals 方法论](/zh-cn/stages/s08-evals/)与 [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)，了解各组件怎么运作；各章的前置要求列在页面顶部。

## 学完能

- 能说出一个 request 从用户输入到最后答案经过哪几步，哪几步是模型在计算、哪几步是程序在执行。（讲义与自我检查）
- 能用自己的话说明一个最小的 agent 循环怎么运作、会在什么情况停下来。（讲义与自我检查）
- 为笔记助理的一个请求画出完整路径图，并标出后面哪一章在讲哪一步。（必做）
- 给定一个需求，判断它该用单次调用、固定 workflow，还是 agent，并说出理由。（必做）
- 对照 mini-SWE-agent 的源代码，逐段说明它在做什么、什么时候停下来。（选做，需要 Python 基础）

## 讲义

先认识三个词，后面会一直用到：

- **大型语言模型**（LLM）：一个训练好的程序。给它一段文字，它预测接下来最可能出现的文字，一小段一小段往下写。各家聊天助理背后都是 LLM。
- **Token**：模型读写文字的单位，大约是英文单字的一部分，或一两个中文字。计价、速度、长度上限都以 token 计算（→ [模型速成](/zh-cn/guide/app-first/#token-与分词)，深入：[S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)）。
- **Context**：每次送进模型的整段输入。模型不会记得上一次调用，它只看得到这次 context 里的内容；context 能放的 token 数有上限，叫上下文窗口（context window）。

整章以**笔记助理**为例。它保存用户的 Markdown 笔记，能回答关于笔记的问题、搜索笔记、创建新笔记。Part II 到 Part VI（S6–S19）的讲义也会沿用这个例子，逐步把它做成完整系统。

### ★ 为什么不只用模型？

好用的 AI 产品很少是「一个模型直接回答」，而是模型加上其他组件组成的系统。

单独一个 LLM 只知道训练时看过的数据，看不到用户的笔记；它只能输出文字，不能自己搜索或保存；每次调用也都从零开始，不记得用户上周说过什么。直接问它「我上周的会议结论是什么」，它只能说不知道，或编一个看似合理的答案，这叫幻觉。

在模型外面加上程序与组件，可以补上这些缺口。柏克莱 BAIR 把这种系统称为**复合式 AI 系统**（compound AI system），并指出质量的进步越来越多来自系统设计。Anthropic 则把能检索、调用工具、访问记忆的模型称为 **augmented LLM**，作为系统的基本组件。

笔记助理的组件大致如下（「深入章节」栏的 S 加数字是章号，代号怎么读见[怎么使用这份路线](/zh-cn/guide/how-to-use/#代号怎么读)）：

| 组件 | 在笔记助理里做什么 | 深入章节 |
|---|---|---|
| 模型 | 理解问题、决定要做什么、写出回答 | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)（怎么调用）；模型内部是 Part I 模型原理（S1–S5） |
| 提示词与 context | 告诉模型它的角色和规则，并放进这次要用的数据 | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)、[S11 Context engineering](/zh-cn/stages/s11-context-engineering/) |
| 检索 | 从约 200 篇笔记里找出和问题相关的几篇 | [S9 检索与 RAG](/zh-cn/stages/s09-rag/) |
| 工具 | `notes_search`、`notes_create` 这类模型可以要求执行的动作 | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)、[S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) |
| 记忆 | 记住「回答用条列、最多三点」这类用户偏好 | [S13 Memory 与个性化](/zh-cn/stages/s13-memory/) |
| 控制循环的程序 | 调用模型、执行工具、决定何时停下 | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) |
| 界面 | 流式显示回答、寄信前让用户确认草稿 | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)、[S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/) |
| 评估、安全与上线 | 确认回答正确、防范攻击、记录成本与延迟 | [S8 Evals 方法论](/zh-cn/stages/s08-evals/)、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)、[S16 安全与治理](/zh-cn/stages/s16-security/)、[S18 部署与架构](/zh-cn/stages/s18-deployment/) |

每加一个组件，就多一处可能出错，也增加延迟与成本。要先确认缺少什么，再决定加什么。如果笔记助理只需要把用户粘贴的文字改写成条列，一次模型调用就够了，不需要检索或工具。

### ★ 一句话怎么变成答案？

用户按下送出之后，一个请求（request）会经过固定的几个步骤；模型要用工具时，中间几步会重复绕圈。

下表是一轮的步骤，每一步后面都有一章专门讲它：

| 步骤 | 发生什么事 | 深入章节 |
|---|---|---|
| 1. 组 context | 系统提示词、对话历史、检索结果、工具说明组合成一段输入 | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)、[S9 检索与 RAG](/zh-cn/stages/s09-rag/)、[S11 Context engineering](/zh-cn/stages/s11-context-engineering/) |
| 2. 分词（tokenize） | 文字被切成 token，变成一串整数 | [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/) |
| 3. Prefill | 模型一次读完整段输入，并把已读过的 token 的中间结果存起来（KV cache），之后不用重算 | [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)、[S5 推论与 serving](/zh-cn/stages/s05-inference/) |
| 4. Decode | 模型一次产生一个 token，每一步依 sampling 设置挑出下一个 | [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)、[S5 推论与 serving](/zh-cn/stages/s05-inference/) |
| 5. 工具调用 | 输出是一个结构化的工具调用，程序去执行它 | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)、[S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) |
| 6. 回填 context | 工具结果放回 context，回到步骤 3，直到模型决定回答 | [S11 Context engineering](/zh-cn/stages/s11-context-engineering/)、[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) |
| 7. 回应与记录 | 流式输出给用户，同时记录 trace、成本、延迟 | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)、[S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/)、[S18 部署与架构](/zh-cn/stages/s18-deployment/) |

表中几个词的意思：**系统提示词**是开发者写给模型的固定说明（「你是笔记助理，只根据用户的笔记回答」）；**流式**是边产生边显示，用户不必等整段写完；**trace** 是这次请求每一步的记录，出问题时用来回头查。

**步骤 3 和 4 是模型真正在计算的地方，两者性质不同。** Prefill 的整段输入已经确定，模型可以并行处理其中的 token。一般的 autoregressive decoding 则要逐步产生输出：先选出第 4 个 token，才能以它为条件计算第 5 个 token 的概率分布，所以输出越长，通常等得越久。每一步模型会给出下一个 token 各候选值的概率，sampling 设置（例如 temperature）决定怎么挑选（→ [模型速成](/zh-cn/guide/app-first/#sampling-与-temperature)，深入：[S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)、[S5 推论与 serving](/zh-cn/stages/s05-inference/)）。

**步骤 5 和 6 让模型能「做事」。** 开发者事先在 context 里列出工具的名称、用途与参数。模型想用工具时，输出的不是给人看的句子，而是一段固定格式的文字，内容相当于 `notes_search(query="会议", range="上周")`。程序认出这段格式、真正去执行，再把结果放回 context，模型下一轮就看得到。

用笔记助理走一次。用户说：「找出我上周的会议笔记，整理成三点摘要，存成一篇新笔记。」为了看清每轮输入如何增加，假设第一轮送进模型的完整输入（固定指示、工具定义和用户消息等）是 1,000 token。表中的数字都是假设值，不是这句话或某个 API 的实测结果；实际数量取决于提示词、工具定义、tokenizer 和工具返回内容。

| 轮次 | 送进模型的输入（prefill） | 模型的输出（decode） | 程序做什么 |
|---|---|---|---|
| 1 | 完整输入，假设 1,000 token | 调用 `notes_search`，25 token | 搜索，找到 3 篇笔记，共 2,400 token |
| 2 | 1,000 + 25 + 2,400 = 3,425 token | 调用 `notes_create`，内容是三点摘要，200 token | 保存，返回「已创建」，20 token |
| 3 | 3,425 + 200 + 20 = 3,645 token | 回答「已整理并存成〈上周会议摘要〉」，20 token | 流式输出给用户，记录这次请求 |

这个请求总共调用了模型 3 次。在这个保留完整历史的例子里，每轮输入都包含前一轮的内容，因此累计为 1,000 + 3,425 + 3,645 = 8,070 token；模型输出共 25 + 200 + 20 = 245 token。工具调用的 token 数包含完整参数，不只表中显示的名称。每轮要放进哪些内容，会在 S11 Context engineering 说明。

<details class="deep">
<summary>深入一点：这个请求花多少钱</summary>

API 依 token 数计价，输出的单价通常是输入的好几倍（原因是上面说的 decode 只能一个一个来，→ [S5 推论与 serving](/zh-cn/stages/s05-inference/)）。假设输入每百万 token 3 美元、输出每百万 token 15 美元（示意，不是任何厂商的报价）：

- 输入：8,070 × 3 ÷ 1,000,000 ≈ 0.0242 美元
- 输出：245 × 15 ÷ 1,000,000 ≈ 0.0037 美元
- 合计约 0.028 美元

输出单价是输入的 5 倍，花费却主要来自输入，因为这个例子每一轮都带上完整历史。两个常见对策：让每一轮的开头（系统提示词、工具说明）保持不变，让 API 的 prompt caching 重用这段已算过的结果、以较低单价计费（→ [S11 Context engineering](/zh-cn/stages/s11-context-engineering/)）；以及不要把整篇工具结果原封不动塞回去（→ [S11 Context engineering](/zh-cn/stages/s11-context-engineering/)、[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)）。注意 KV cache 是「一次调用之内」不重算已读过的 token；prompt caching 是「跨调用」重用相同的开头，两者相关但不同。

</details>

模型本身为什么能做到步骤 3–4，是 S1 神经网络基础到 S4 Post-training 与 reasoning 的内容；整个循环怎么评估、怎么防攻击、怎么上线，是后面几章的内容（[S8 Evals 方法论](/zh-cn/stages/s08-evals/)、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)、[S16 安全与治理](/zh-cn/stages/s16-security/)、[S18 部署与架构](/zh-cn/stages/s18-deployment/)）。表外还有三章：

- **S13 Memory 与个性化**：步骤 1 组 context 时读取用户的长期记忆，步骤 7 之后把值得记住的事写回去。
- **S15 Multi-agent**：步骤 5 调用的「工具」也可以是另一个 agent，由它跑自己的一整条路径再回报结果。
- **S19 真实 agent 系统与毕业专题**：把整条路径组成一个长时间运作的真实系统，不对应单一步骤。

模型只会输出文字，搜索、保存、寄信都是程序执行的。所以模型能做什么，取决于开发者给它哪些工具，安全把关也落在程序这一侧（→ [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/)、[S16 安全与治理](/zh-cn/stages/s16-security/)）。

### ★ 下一步该由谁决定？

用模型和工具组系统有两种方式，差别在「下一步由谁决定」。

**Workflow** 的步骤由程序事先写好，模型只负责每一步的内容。**Agent** 的下一步由模型自己决定，程序只负责执行与回填结果（见[术语表](/zh-cn/reference/glossary/)）。上一节的步骤 6「回到步骤 3」就是 agent 的循环：绕几圈、每圈用哪个工具，都由模型决定。

以笔记助理的三个需求为例：

| 需求 | 做法 | 谁决定步骤 |
|---|---|---|
| 「把这段笔记改写成条列」 | 单次调用：一次 prompt、一次回答 | 只有一步，不需要决定 |
| 「每天早上 8 点，把昨天添加的笔记整理成摘要」 | Workflow：程序捞出昨天的笔记 → 调用模型摘要 → 保存，每天都是这三步 | 程序 |
| 「帮我准备明天和设计团队的会议」 | Agent：模型可能先搜索「设计团队」，看到上次提到预算，再搜索「预算」，最后整理成清单；要搜几次、搜什么，事先写不死 | 模型 |

Workflow 的流程可预测、好测试、成本固定，但无法处理没写进流程的情况。Agent 能走事先想不到的路径，延迟和成本却较高，也较难预测。错误还会累积，例如第一步搜错关键字，后面整理得再好，结论仍然会错。

选 workflow 或 agent，要看愿意把多少控制权交给模型。能用 workflow 稳定完成的事，改成 agent 通常会更慢、更贵，也更难调试。实际系统常混用两者，例如把 workflow 中的一步交给小 agent。

<details class="deep">
<summary>深入一点：Anthropic 整理的五种 workflow</summary>

Anthropic〈Building effective AI agents〉把常见的 workflow 整理成五种，现在记得名称即可，[S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)会细讲：

- **Prompt chaining**：上一步的输出当下一步的输入，例如先列大纲、再依大纲写全文。
- **Routing**：先分类，再交给不同的处理流程，例如把用户消息分成「问问题」「添加笔记」两条路。
- **Parallelization**：同时跑几个调用再合并结果。
- **Orchestrator-workers**：由一个模型把工作拆开，分给其他调用完成。
- **Evaluator-optimizer**：一个调用产生结果，另一个评分并要求修改，反复几轮。

</details>

### ★ 什么时候该做 agent？

Agent 的能力可以分级；分级的重点是提醒你，多数需求停在低等级就够了。

Google / Kaggle 的〈Introduction to Agents〉白皮书把 agent 系统分成五级。对照笔记助理：

| 等级 | 白皮书的描述 | 笔记助理的样子 |
|---|---|---|
| Level&nbsp;0 | 只有模型、没有工具的推理系统 | 只能凭训练数据回答，看不到用户的笔记 |
| Level&nbsp;1 | 接上工具，能查实时信息 | 能调用 `notes_search` 查笔记再回答 |
| Level&nbsp;2 | 能为多步骤任务做规划、主动管理 context | 能完成「把上周的会议整理成周报」这类多步骤任务，并挑出该放进 context 的笔记 |
| Level&nbsp;3 | 多个 agent 分工合作 | 一个负责搜索、一个写草稿、一个检查引用（→ [S15 Multi-agent](/zh-cn/stages/s15-multi-agent/)） |
| Level&nbsp;4 | 能自己补上缺少的工具或 agent | 发现没有「导出 PDF」的工具时，自己做一个加进来 |

**什么时候值得做 agent。** OpenAI〈A Practical Guide to Building Agents〉列了三种情况：

1. 决策复杂，需要判断而非规则。
2. 规则多到难以维护。
3. 大量依赖非结构化数据（文档、对话）。

Anthropic〈Building effective AI agents〉的建议更直接：先找最简单的解法，单次调用加检索够用就不要做 agent；agent 用延迟和成本换弹性，而且错误会累积。

把两份建议合起来，判断顺序是：

1. 单次调用（必要时加上检索）能不能做到？能就停在这里。
2. 步骤能不能事先写死？能就用 workflow。
3. 步骤真的无法事先决定，而且符合上面三种情况之一，才考虑 agent。

套到笔记助理：「每天摘要昨天的笔记」步骤固定，三种情况都不符合，用 workflow。「准备明天的会议」要在一堆非结构化的笔记里判断什么相关、下一步搜什么，符合第 1、3 种，才是 agent 的好题目。

判断依据是下一步能不能事先决定。一个有 10 个步骤、每步都写得清楚的流程，仍然适合用 workflow。规则少而明确时，直接写成程序最可靠。

### ★ 一个 agent 的骨架多小？

一个能修程序 bug 的完整 agent，核心可以只有一百多行，就是上面那个循环。

这个例子能让你看清楚 agent 的基本循环有多小。后面会学到的 harness，是包住模型、让 agent 可靠运作的那层程序。权限、checkpoint、compaction 等组件都加在循环外面（→ S12 Agent loop 与 harness）。

**它长什么样。** [mini-SWE-agent](https://github.com/SWE-agent/mini-swe-agent) 是 SWE-bench 团队写的极简 coding agent（SWE-bench 是一组用真实 GitHub issue，也就是开源项目上回报问题的单子，测试模型能不能修好程序的评测题）。README 说 agent 类别约 100 行；目前的 `default.py` 不到 200 行，多出来的是设置与序列化。它的设计有三个特点：

- **只有一个工具**：执行 bash 指令（bash 是在终端里下指令操作文件的方式）。每个动作用独立的 `subprocess.run` 执行。
- **对话历史完全线性**：每一步只是把新消息接在后面，不删改旧内容。
- **主循环很单纯**：把历史送给模型 →（由 model 层）从回应中取出指令 → 由 environment 执行 → 把输出接回历史，再重来。

它会在这些情况停下：模型送出约定好的完成指令；触发步数或成本上限；触发实际执行时间（wall-clock）上限；模型连续太多次没有照格式输出指令。

用一个示意的任务走一次：「`test_parse_date` 测试失败，修好它。」指令本身看不懂没关系，知道它们依次在找档、读档、改档、跑测试即可。

1. 模型输出 `grep -rn "def parse_date" src/`；执行结果「`src/utils/date.py:12`」接回历史。
2. 模型输出 `sed -n '1,40p' src/utils/date.py`，读到函数内容，接回历史。
3. 模型输出一行修改文件的指令，执行结果接回历史。
4. 模型输出 `python -m pytest tests/test_date.py`，结果「1 passed」接回历史。
5. 模型送出完成指令，循环结束。

每一圈都对应路径表的步骤 1–6：历史就是 context，bash 指令就是工具调用，指令输出就是回填的结果。

**只有 bash 为什么够用。** bash 本身就能读档、搜索、编辑、跑测试，等于一个通用工具。代价有两个：没有持续的 shell 状态（`cd`、环境变量不会保留到下一步）；也没有 SWE-agent 那种专为模型设计的查看与编辑指令（→ [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) 的 ACI）。

基本循环很小，真实产品的复杂度主要来自其他需求。哪些指令要先问用户？跑到一半当掉怎么接续？历史太长怎么压缩？这些会在 S12 Agent loop 与 harness 说明。

<details class="deep">
<summary>准备动手做：选做题读 default.py 前要知道的事</summary>

- **文件分工**：`agents/default.py` 是 agent 类别，负责循环与停止判断；解析模型回应、取出指令的程序在 model 层；真正执行指令的是 environment。看到 `message["extra"]["actions"]` 时，知道它是 model 层解析好放进来的即可。
- **每步独立执行的后果**：因为 `cd` 不会保留，模型每次都得在同一行指令里先切换目录再执行。好处是每一步互不干扰、容易重现。
- **线性历史的后果**：整段历史就是完整的记录，容易保存、重播与调试；但每一步都让 context 变长，任务一长就会碰到上一节算过的成本问题，这正是 S12 Agent loop 与 harness 里 compaction 要解决的事。

</details>

### 接下来怎么走

读完这一章之后，依目标选一条路：

| 你的目标 | 路线 | 说明 |
|---|---|---|
| 把 LLM 接进产品、做出 AI 应用或 agent（多数人） | S0 AI 系统概观 → [模型速成](/zh-cn/guide/app-first/#模型速成) → [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) → … → [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) | 模型速成用十个短主题讲完做应用最少要知道的模型知识。应用的 14 章（S6–S19）不需要 Part I 模型原理（S1–S5）；用到模型概念时，会先连回模型速成，再标出「深入：Sn 章名」 |
| 想懂模型内部怎么运作，或要研究、训练模型、做推论基础设施 | S0 AI 系统概观 → [Part I 模型原理（S1–S5）](/zh-cn/stages/s01-neural-networks/) → 应用的 14 章（S6–S19） | Part I 模型原理（S1–S5）由下往上讲神经网络、Transformer、预训练、后训练、推论，比较底层、用到较多数学，是选修的深入路线 |
| 先看懂 AI 系统在做什么，暂时不写程序 | 理解路线：和第一条同样的顺序 | 每章读讲义、做「先试一下」与自我检查，跳过要写程序的题目；见[怎么使用这份路线](/zh-cn/guide/how-to-use/#先选路线) |

不确定就走第一条。走到一半想知道「为什么」时，再回头读 Part I 模型原理的对应章节；[应用路线页](/zh-cn/guide/app-first/)说明什么时候值得读哪一章。

每一章的实践分两种。**必做题**是主线，搭配讲义就能完成；**进阶题**可以不做，在浅显模式下收合起来。标成「选做」的小题（例如本章的源代码阅读）同样可以跳过。进阶题串成两个项目：**系统项目**（A6–A19，[代号说明](/zh-cn/guide/how-to-use/#代号怎么读)）从 S6 LLM API 与应用基本功开始，一章一章做出你自己的 AI 应用；**模型项目**（M1–M5）在 Part I 模型原理（S1–S5）亲手训练小模型。

## 实践

理解路线（不写程序）：做完「先试一下」就可以跳到自我检查。

### 先试一下（约 10 分钟）

1. 回到上面笔记助理的三轮表格。如果第 1 轮的搜索只找到 1 篇笔记、共 600 token，第 2 轮送进模型的输入是多少 token？

   <details class="hint">
   <summary>对照答案</summary>

   1,000 + 25 + 600 = 1,625 token。在这个保留完整历史的例子里，下一轮的输入是「上一轮的输入 + 模型上一轮的输出 + 工具结果」，所以工具结果越长，后面每一轮也跟着变长。

   </details>

2. 「用户每添加一篇笔记，就自动加上 3 个标签」该用单次调用、workflow 还是 agent？

   <details class="hint">
   <summary>对照答案</summary>

   Workflow。步骤固定（添加笔记 → 调用模型产生标签 → 保存），由程序决定；模型只负责「标签是什么」这一步的内容，不需要决定下一步做什么。

   </details>

### 必做：画出 request 路径并判断该不该做 agent

**目标**：画出 AI 系统的请求路径，并在三种情境下判断是否需要 agent。这题不需要读或写程序。

**步骤**
1. 选笔记助理的一个请求（例如「把我这周的读书笔记整理成一份待办清单，存成新笔记」），画出它的完整路径。至少包含上表的 7 个步骤，每个方框标上对应的章号。
2. 在图上用另一种颜色标出：哪些步骤由程序决定、哪些由模型决定。这就是 workflow 与 agent 的分界。
3. 写三个需求情境（例如「每天把信件摘要寄给我」「帮我修这个 bug」「回答公司 FAQ」），分别判断该用单次调用、workflow 还是 agent，各写两三句理由。

**验收**
- 路径图至少 7 个步骤，每个步骤都标上上表的对应章号；图旁另外说明下面这几章分别作用在哪一段（依[一句话怎么变成答案？](#-一句话怎么变成答案)表格后「表外还有三章」那段说明）：
  - S1 神经网络基础到 S4 Post-training 与 reasoning
  - S8 Evals 方法论
  - S13 Memory 与个性化到 S16 安全与治理
  - S19 真实 agent 系统与毕业专题
- 三个情境的判断都引用了「何时该做 agent」的条件之一。

**提示**
- 画图可以用纸笔、Excalidraw 或 Mermaid，TypeScript 和 Python 读者做法相同。
- 卡住时：
  - 重读：[一句话怎么变成答案？](#-一句话怎么变成答案)、[什么时候该做 agent？](#-什么时候该做-agent)
  - 延伸：Anthropic〈Building effective AI agents〉的「Building blocks, workflows, and agents」段

#### 选做：对照 mini-SWE-agent 源代码（需要 Python 基础）

不会 Python 可以跳过，不影响后面任何一章。

**步骤**
1. 打开 mini-SWE-agent 的 [agent 类别](https://github.com/SWE-agent/mini-swe-agent/blob/main/src/minisweagent/agents/default.py)，为每个方法写一句「它做什么」，并把主循环的每一步对应回你图上的步骤。解析模型回应、取出指令的程序不在这个文件里，而在 model 层；看到 `message["extra"]["actions"]` 时知道它从哪来即可。
2. 找出循环的所有停止条件，以及执行指令失败时会发生什么。

**验收**
- mini-SWE-agent 的每个方法都有一句说明，至少列出 3 种停止条件（例如完成指令、步数或成本上限、连续格式错误）。

**提示**
- 读之前先看[一个 agent 的骨架多小？](#-一个-agent-的骨架多小)和其中的「准备动手做」。
- 想实际跑 mini-SWE-agent 的话，需要一组模型 API key，费用通常在几分钱等级；不跑也能完成这题。

## 自我检查

1. workflow 和 agent 的差别是什么？为什么「agent 比较先进」是错误的说法？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：差别在「下一步由程序还是模型决定」。**常见错法**：把差别说成步骤多寡或聪明程度；两者是控制权的取舍，不是好坏。**回读**：[下一步该由谁决定？](#-下一步该由谁决定)

   </details>

2. 一个 request 在 prefill 和 decode 两个阶段分别在做什么？（细节见[模型速成〈KV cache〉](/zh-cn/guide/app-first/#kv-cache以及为什么输出-token-比较贵)；深入：S5 推论与 serving。现在说出大意即可。）

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：prefill 一次读完已知的输入、可以同时算；decode 一次产生一个 token、只能依次来。**常见错法**：把两者都想成逐字处理；只有 decode 必须一个一个来。**回读**：[一句话怎么变成答案？](#-一句话怎么变成答案)

   </details>

3. mini-SWE-agent 只有 bash 一个工具，为什么还能解很多程序问题？这个设计放弃了什么？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：bash 能读档、搜索、编辑、跑测试，等于通用工具。**常见错法**：只答优点；要说出放弃的两件事：持续的 shell 状态，以及专为模型设计的查看与编辑指令。**回读**：[一个 agent 的骨架多小？](#-一个-agent-的骨架多小)

   </details>

4. 情境题：主管想做一个「自动处理退款」的 agent，退款规则有 5 条、都写得很清楚。你会建议做 agent 吗？为什么？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：规则少而明确、下一步能事先决定，写成程序或 workflow 最可靠。**常见错法**：因为「自动处理」或涉及判断就选 agent。**回读**：[什么时候该做 agent？](#-什么时候该做-agent)

   </details>

5. 不看讲义，用笔记助理的请求「找出上周提到预算的笔记，回答预算是多少」想一次：为什么模型第 2 次被调用时的输入比第 1 次长？多出来的是哪些内容？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：在本章保留完整历史的例子里，第 2 次的输入包含第 1 次的工具调用与搜索结果。**常见错法**：以为模型记得上一轮，所以不必提供先前内容。**回读**：[一句话怎么变成答案？](#-一句话怎么变成答案)

   </details>

6. 单独一个 LLM 有哪三个先天限制？笔记助理分别用哪个组件补上？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：看不到用户的数据（检索）、只能输出文字（工具）、不记得上次对话（记忆）。**常见错法**：说「换更大的模型」就能补；这三个缺口要靠模型外的组件。**回读**：[为什么不只用模型？](#-为什么不只用模型)

   </details>

<section class="deep-section">

## 延伸阅读

讲义已经涵盖这一章需要的内容。下面的数据适合想看原文、或想找更多例子的人，都不是必读。

### 工程指南与白皮书

- [Anthropic: Building effective AI agents](https://www.anthropic.com/research/building-effective-agents)（2024-12-19）— augmented LLM、五种 workflow 与「何时不用 agent」的原文，每种 workflow 都附了使用情境。
- [Kaggle: Introduction to Agents](https://www.kaggle.com/whitepaper-introduction-to-agents)（2025-11）— agent 的组成（模型、工具、编排层）与 Level 0–4 分级的原文。偏 Google 生态，产品段可略过。
- [OpenAI: A Practical Guide to Building Agents](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf) — 「何时该做 agent」三个条件的出处，另有 guardrail 与编排模式的实务建议。

### 观念与综述

- [BAIR: The Shift from Models to Compound AI Systems](https://bair.berkeley.edu/blog/2024/02/18/compound-ai-systems/)（2024-02-18）— 为什么系统设计比单一模型更重要，附了多个产品的实例。
- [Lilian Weng: LLM Powered Autonomous Agents](https://lilianweng.github.io/posts/2023-06-23-agent/)（2023-06-23）— planning、memory、tool use 的经典整理；部分例子已过时，但分类仍好用。
- [Kapoor et al. 2024, AI Agents That Matter](https://arxiv.org/abs/2407.01502) — agent 评估只看准确率、不看成本的问题；先创建怀疑精神，[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)会再用到。
- [applied-llms.org: What We've Learned From A Year of Building with LLMs](https://applied-llms.org/)（2024-06）— 读 Strategic 部分，看实际做产品的团队怎么取舍。

### 课程与地图

- [Stanford CS 329Z](https://cs329z.stanford.edu/) — 第 1 讲幻灯片，整门课的地图。
- [roadmap.sh AI Engineer](https://roadmap.sh/ai-engineer) — 拿来检查有没有漏掉的主题，不适合当教材。

### 程序

- [SWE-agent/mini-swe-agent](https://github.com/SWE-agent/mini-swe-agent) 的其他文件：environment 与 model 的实践，之后自己写 harness 时（→ S12 Agent loop 与 harness）可以回来参考。

### 中文资源

- [台大 李宏毅 Introduction to GenAI and ML 2025 秋](https://speech.ee.ntu.edu.tw/~hylee/GenAI-ML/2025-fall.php) — 繁中；第一讲的整体介绍。
- [台大 李宏毅 生成式 AI 导论 2024](https://speech.ee.ntu.edu.tw/~hylee/genai/2024-spring.php) — 繁中；由上而下讲生成式 AI 的原理，适合当整条 Part I 模型原理的预习。
- [RUC《大语言模型》](https://llmbook-zh.github.io/) — 简中；第 1–2 章的发展脉络与概览。

</section>
