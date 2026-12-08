---
# Generated from src/content/docs/stages/s12-agent-harness.md by scripts/zh-cn.mjs. Do not edit.
title: S12 Agent loop 与 harness
head:
  - tag: title
    content: AI agent 怎么做？手写 agent loop（S12）｜Token2Agent
description: AI agent 怎么做：不用框架，手写「模型决定、程序执行、结果回填」的 agent loop，再加上权限、停止条件、错误处理与长任务的 context 管理，并用多次试跑判断改动有没有用。
sidebar:
  order: 12
  label: S12 Agent loop 与 harness
---

:::note[这一章]
**前置**：[S8 Evals 方法论](/zh-cn/stages/s08-evals/)、[S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/)、[S11 Context engineering](/zh-cn/stages/s11-context-engineering/)；模型知识见 [模型速成](/zh-cn/guide/app-first/#模型速成)

**衔接**：→ [S13 Memory 与个性化](/zh-cn/stages/s13-memory/)、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)
:::

:::tip[理解路线重点]
- Agent 只是一个循环：模型决定下一步，程序执行，直到完成或该停。
- 笔记助理寄信前一定先问人；这由程序强制，不是写在提示词里。
- 改了循环外的程序，要多题、多次试跑比数字，才知道有没有变好。
:::

## 在做什么

S10 工具与 MCP 让模型能调用工具。要完成多步骤任务，就把模型放进循环：模型决定下一步，程序执行后把结果放回 context，直到模型宣布完成。S0 AI 系统概观的 mini-SWE-agent 用的就是这个做法。

循环还需要权限、停止条件、错误处理、状态、长时程的 context 管理与 skills，这些程序合称 harness。每个组件都在处理模型本身的某个限制。本章会从最小的 agent eval 开始，检查这些设计是否让 agent 更安全、可靠，出错时能停下来。

## 学完能

- 能手写一张 agent loop 的 trace 表：每一轮模型决定什么、harness 做什么（含权限判断）、回填什么、因为哪个停止条件结束。（讲义与自我检查）
- 说出 LangGraph、OpenAI Agents SDK 这类框架帮你做了哪些事、藏起了哪些决定；两题实践都刻意不用框架。（讲义与自我检查）
- 不用任何框架，手写一个有权限闸门、hooks、停止条件的 agent loop，并解释每一行在做什么。（必做）
- 为每个工具决定在 plan / ask / auto 三种模式下的行为，并证明高风险动作一定会先询问。（必做）
- 每次改 harness 都用「n 题 × k 次试跑」的 pass^k 与信赖区间判断有没有变好，而不是看一两次的结果。（必做）
- 为长任务选择 compaction 或 sub-agent 隔离（以及深入区块的 context reset、structured notes），并说出取舍。（进阶）

## 讲义

Agent 的**模型**负责决定下一步，例如选工具、给参数，或宣布完成。其余程序称为 **harness**，负责执行工具、检查权限、记录步骤及决定何时停止（见[术语表](/zh-cn/reference/glossary/)）。循环分成四步：

1. 把目前的 messages（系统提示词、工具定义、用户请求、到目前为止的所有工具调用与结果）送给模型。
2. 模型回复。如果回复里有工具调用，harness 先过权限检查，再执行。
3. 把工具结果接回 messages。
4. 检查停止条件；没有要停，就回到第 1 步。

整章都用同一个例子：**笔记助理**（用户小林），工具沿用 S10 工具与 MCP 的名称与分级：`notes_search`（低风险）、`notes_create`（中）、`email_draft`（中，只建草稿）、`email_send`（高，真的寄出）。

### ★ 一个例子走完全程

模型每一轮只决定一步，harness 执行后把结果放回去，模型看了结果再决定下一步。

用户在 ask 模式（每个写入动作都先问，见下方 🔒 一节）送出：「把上周的会议笔记整理成周报，存成新笔记，再帮我写一封给主管的信件草稿。」下表是一次完整的执行记录（trace）。token 数是示意，但加总都算过：

| 轮 | 这一轮送出的 context | 模型的决定 | harness 做的事 | 回填的结果 |
|---|---|---|---|---|
| 1 | 3,000 token | 调用 `notes_search(query="会议", 范围=上周)` | 低风险，直接执行 | 4 篇会议笔记的摘录，约 2,400 token |
| 2 | 约 5,450 | 调用 `notes_create(title="周报 10/26–11/1", body=…)`，内文约 600 token | 中风险，ask 模式 → 问用户，用户允许 | `{id: "n_311"}` |
| 3 | 约 6,080 | 调用 `email_draft(to="主管", …)` | 中风险 → 问用户，允许；工具回错 | 错误：「to 必须是 email 地址」；`email_draft` 连续失败 1 次 |
| 4 | 约 6,420 | 调用 `request_human_input("主管的 email 是？")` | 暂停，等用户回复 | 「chen@example.com」 |
| 5 | 约 6,480 | 再调用 `email_draft(to="chen@example.com", …)` | 问用户，允许；成功 | `{draft_id: "d_88"}`；失败计数归零 |
| 6 | 约 6,810 | 不再调用工具，回复「周报已存成笔记，信件草稿在草稿匣，尚未寄出」 | 停止条件成立：模型宣布完成 | — |

从这张表可以看出几件事：

- **下一步是看了结果才决定的。** 第 3 轮失败之前，没有人（包括写程序的你）知道需要第 4 轮去问 email。这就是 agent 和 workflow 的差别：workflow 的步骤由程序事先写好，agent 的下一步由模型决定（← [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)）。步骤的数量与顺序要看中途的结果才知道时，workflow 就不够了。
- **错误也是一种结果。** 工具失败不会让程序当掉，而是变成一段短的错误消息回给模型，模型自己修正。
- **这个例子保留完整历史。** 6 轮的输入合计是 3,000 + 5,450 + 6,080 + 6,420 + 6,480 + 6,810 = 34,240 token，约是最后一轮 context 的 5 倍。在这种做法下，步数越多，成本成长得比步数还快，这就是 prompt caching（← S11 Context engineering）和下面的长时程 context 管理重要的原因。

这种「想一步、做一步、看结果」交错进行的方式叫 **ReAct**（Yao et al. 2023）。另外两种常见变化：**plan-and-execute** 先让模型列出完整计划再逐步执行，适合步骤事先就看得清楚的任务；**reflection**（例如 Reflexion，Shinn et al. 2023）在失败后让模型用文字检讨，带着检讨重试。三者底下都是同一个循环。

上表用的是反复调用的普通模型 API，多步骤能力来自循环与 harness。LangGraph、OpenAI Agents SDK 等框架也会包装这个循环，并决定 state 的保存方式、选定工具后能否暂停、hooks 与权限的位置、trace 格式，以及换模型的难易度。先自己写一次，之后就比较容易理解框架的设计。

这段就是上面四步的程序写法；不写程序可以跳过。骨架大约十几行（伪代码）：

```text
messages = [system, user_request]
loop:
  if 停止条件成立: break
  reply = model(messages, tools)
  messages.append(reply)
  if reply 没有工具调用: break            # 模型宣布完成
  results = []
  for call in reply.tool_calls:
    decision = pre_tool_use(call)          # 允许 / 询问 / 拒绝
    result = 执行(call) 或 拒绝原因
    post_tool_use(call, result)            # 写 trace
    results.append(tool_result(call.id, result))
  messages.append(results)                 # 回填格式见下方展开
```

API 的回复会标出模型这次有没有要求调用工具。一次回复可能有好几个工具调用，每个各自过权限，不能只处理第一个。每一个工具调用都要回一个结果给模型，回给模型的格式依厂商而定（见展开）。

<details class="deep">
<summary>准备动手做：怎么检测工具调用、怎么回填结果</summary>

- **怎么检测工具调用**：Anthropic API 回复的 `stop_reason` 是 `tool_use`；OpenAI Chat Completions 的 `finish_reason` 是 `tool_calls`。工具结果要带上对应的调用 ID 返回；Anthropic 的 `tool_result` 可以标 `is_error: true` 告诉模型这是错误。
- **多个工具调用怎么回填**：Anthropic 要把同一轮所有 `tool_result` 放进同一则 user 消息，排在任何文字之前；OpenAI 则是每个调用一则 `role: "tool"` 消息，带上 `tool_call_id`。

</details>

<details class="deep">
<summary>准备动手做：reasoning model 的 thinking 要传回</summary>

有些 API 要求在工具调用的循环中，把上一轮的 thinking 内容原样传回（interleaved thinking，← S6 LLM API 与应用基本功），自己组 messages 时不要把它丢掉。

</details>

### ★ 循环外面要包哪些程序？

Harness 记录了上一节表格里的每一步。这份 trace 可以用来 debug、恢复执行，之后也能做成 eval。

常见的 harness 组件：

- **权限**：这个动作能不能做、要不要先问（下一节）。
- **Hooks**：在工具执行前后插入的程序。`pre_tool_use` 在执行**前**判断允许 / 询问 / 拒绝，也可以改写参数；`post_tool_use` 在执行**后**记录或检查结果。
- **State / checkpoint**：把目前进度存下来，当掉或暂停后能接着跑。
- **Retry**：处理暂时性错误（← S6 LLM API 与应用基本功的 retry 与 idempotency；retry 见[什么时候该停下来？](#-什么时候该停下来)，idempotency 见本节下方）。
- **人工介入**（HITL）：需要人决定时暂停。
- **Budget**：步数、token、金额的上限。
- **Telemetry**：每一步都进 trace（← S6 LLM API 与应用基本功）。

**状态只存一份。** [12-factor-agents](https://github.com/humanlayer/12-factor-agents) 第 5 条建议把「执行状态」（现在第几步、在等什么）和「业务状态」（发生过哪些消息与工具调用）尽量合成一份只往后追加的事件记录。以上面的例子来说，第 4 轮暂停等用户时，harness 只要存下前 4 轮的事件；用户隔天才回复也没关系，读回记录、接上回复，就从第 5 轮继续。

**Checkpoint 恢复时最怕重复执行。** 假设程序在第 2 轮 `notes_create` 执行完、但结果还没写进记录时当掉。恢复后这个调用会再执行一次，用户就有两份周报。做法是每个有副作用的操作都有自己的 operation ID，当成 idempotency key（← S6 LLM API 与应用基本功）：

1. harness 在操作第一次被规划时产生 ID。
2. 把 ID 连同调用内容存进 checkpoint，然后才执行。
3. 恢复时重播同一个操作就沿用同一个 ID；工具查到这个 ID 做过，就直接返回先前的结果。

工具要在同一个交易里写入结果与这个 key（或把 key 传给支持 idempotency key 的下游 API），否则工具执行完、写入 key 之前当掉仍会重复。反例：不要用「session ID + 轮数」当 key。一轮可以有好几个工具调用，同一轮建两篇笔记时，第二个 `notes_create` 会被误判成重复。

**工具在哪里执行。** 会执行程序或指令的工具，要关在 sandbox 里（← [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/)：容器、只挂工作目录、默认没有网络）。到了 agent，模型会连续做很多步，一个被诱导的步骤可能接着被下一步放大，所以 sandbox 的范围要包住整个 agent 能碰到的东西，而不只是单一工具。必做题每次试跑都从原始文件夹复制一份干净副本，就是最简单的数据隔离：agent 怎么乱改都不会动到原始数据。但它不限制读取范围、网络或指令执行，不能取代 sandbox，所以工具也要把路径限制在副本文件夹内。

Harness 的各项限制都要由程序执行，模型看不到，也无法绕过。系统提示词可以说明规则，但不能取代这些程序。

<details class="deep">
<summary>深入一点：brain 与 hands 分离、无状态 reducer</summary>

- Anthropic〈Scaling Managed Agents: Decoupling the brain from the hands〉把系统拆成三块：session（只会往后追加的事件记录）、harness（调用模型并分派工具的循环）、sandbox（执行程序的地方）。三者可以各自替换，例如 harness 当掉重启时，session 和 sandbox 都不受影响。
- 12-factor-agents 第 12 条更进一步：把 agent 写成无状态的 reducer，输入「事件记录」，输出「下一步」。这样任何一个时间点都能重播、测试，也容易把同一个 session 搬到另一台机器上接着跑。

</details>

### 🔒 哪些动作要先问用户？

权限要从第一版就做，不要等到 S16 安全与治理才补。它决定的是「模型想做的事，harness 准不准做」。

常见的三种模式：

| 模式 | 行为 | 适合 |
|---|---|---|
| **plan** | 只能用唯读工具探索，最后提出计划；任何写入都被挡下 | 刚接手陌生任务、想先看 agent 打算做什么 |
| **ask** | 每个写入或执行动作都先问用户 | 默认模式 |
| **auto** | 白名单内的动作直接执行，不再询问 | 低风险、可逆、范围清楚的工作 |

套到笔记助理的四个工具：

| 工具（S10 工具与 MCP 的风险） | plan | ask | auto |
|---|---|---|---|
| `notes_search`（低） | 执行 | 执行 | 执行 |
| `notes_create`（中） | 挡下 | 询问 | 执行并记录 |
| `email_draft`（中） | 挡下 | 询问 | 执行并记录 |
| `email_send`（高） | 挡下 | 询问 | **仍然询问** |

最后一列是这一章的检查点：不管在哪个模式，S10 工具与 MCP 标为高风险的动作（把用户数据送到系统外、不可复原、有成本）都必须先确认。实践上，权限检查就是 `pre_tool_use` hook：在工具真正执行之前判断「允许 / 询问 / 拒绝」。被拒绝时，把原因当成工具结果回给模型（例如「用户拒绝寄出，请改存成草稿」），让它换个做法，而不是让循环当掉。

询问时，确认画面要显示实际会发生的事：要寄给谁、主旨与内文、能不能收回；删除的话是哪些文件（清单与数量）、能不能复原。只问「确定吗？」等于没问（确认界面的设计 → S17 产品与 AI UX）。批量动作再加一条规则：一次影响超过 N 笔（例如 10 笔）时，不管在哪个模式都先询问。

提示词里的「寄信前请先问我」可能被模型忽略，也可能被 prompt injection 盖掉（← S9 检索与 RAG）。权限限制必须放在模型绕不过的程序层。完整的威胁模型与 auto 模式分类器设计，会在 S16 安全与治理说明。

### ★ 什么时候该停下来？

Agent 不会自己知道何时该放弃，停止与求助的规则要由 harness 决定。

**停止条件**至少要有这几种：模型宣布完成（不再调用工具）、达到步数上限、token 或金额上限、同一个工具连续失败太多次、遇到需要人决定的事。前三种是正常结束或预算保护，后两种要**升级给人**：停下来，告诉用户停在哪里、为什么。

**错误分两种处理。**

- **暂时性错误**（429、5xx、超时）：由 harness 依 S6 LLM API 与应用基本功的规则退避重试，模型完全不用知道。
- **工具逻辑错误**（参数不对、找不到文件）：把精简的错误消息放回 context，让模型自己修，就像上面第 3 轮。但要计数：同一个工具连续失败约 3 次就停下来升级给人，成功一次就归零。

用例子算一次：假设第 3 轮之后，模型连续 3 次都把 `to` 填成「主管」。没有计数的话，它会一直重试到步数上限 15，白白多跑 10 轮，而且每一轮都重送 6,000 多 token 的历史。有计数的话，第 3 次失败后就停下，回报「`email_draft` 连续失败 3 次：缺少收件人 email」。

[12-factor-agents](https://github.com/humanlayer/12-factor-agents) 的 #5–#9 刚好是一组，可以当成设计清单：

- **#5 统一执行状态与业务状态**：见上面的 [harness 组件](#-循环外面要包哪些程序)一节。
- **#6 用简单的 API 启动、暂停、恢复**：等待人或长时间作业时，agent 应该能停下来，之后从原处接着跑。
- **#7 通过工具调用找人**：把「问人」设计成一个工具（例如上面的 `request_human_input`），而不是让模型直接输出一段文字问句。这样 harness 才分得出「模型在问问题」和「模型做完了」。
- **#8 掌握自己的控制流程**：某些工具调用（要求澄清、部署）应该跳出循环等待，而不是直接执行。
- **#9 把错误压缩进 context**：只放精简的错误消息，不放整段 stack trace；并配合上面的失败计数。

碰到步数上限时，要把这次执行记成失败，并记下原因。Agent 即使给了回答，也可能只是被上限截断的半成品。

### ★ Context 装不下怎么办？

S11 Context engineering 处理的是「这一次放什么进 context」；这里处理的是任务长到 context 窗口装不下的时候。

上面的例子只有 6 轮。如果小林要的是「整理全部约 200 篇笔记」，每篇平均约 1,500 token，光读完就是 30 万 token，还没算每一轮重送的历史。Anthropic〈Effective context engineering for AI agents〉列出几种做法，最先要会的是这两种：

- **Compaction**：快满时把前面的对话缩短，用缩短后的版本接着跑。最轻的一种是 tool-result clearing：把很久以前的工具输出清掉，只留「调用过什么」，文章称它是最安全、最轻量的 compaction；还不够，再请模型把前面的对话摘要。难处在决定留什么。
- **Sub-agent 隔离**：把一段探索交给 **sub-agent**。sub-agent 是主 agent 通过工具调用启动的另一个 agent 循环，有自己干净的 context；它做完之后只返回约 1,000–2,000 token 的摘要。例如主 agent 开 4 个 sub-agent，各读 50 篇笔记（约 7.5 万 token），各返回 1,500 token 的重点；主 agent 的 context 只增加约 6,000 token，而不是 30 万。

每个 sub-agent 都要重新读一遍材料，总 token 用量通常更多。这种做法能减少主 agent 的 context，却未必省钱。多 agent 的分工与协调会在 S15 Multi-agent 说明。

<details class="deep">
<summary>深入一点：structured notes 与 context reset</summary>

- **Structured notes**：agent 定期把进度、待办、发现写进 context 外的文件，需要时再读回来。
- **Context reset** 和 compaction 不同：compaction 是同一个 agent 带着缩短的历史继续跑，保有连续性；reset 是清空 context、开一个新 agent，靠一份结构化交接文档接手，代价是交接文档没写到的细节都会遗失。Anthropic〈Harness design for long-running apps〉提到，某些模型接近它「以为」的 context 上限时会急着收尾（文章称为 context anxiety），当时 reset 是必要的；换成较新的模型后这个现象大致消失，reset 就被拿掉、改用自动 compaction。

</details>

<details class="deep">
<summary>准备动手做：compaction 的触发与顺序</summary>

- **触发阈值**：用每一轮实际送出的 token 数判断（API 回应里的 usage 字段），例如超过窗口的 50% 就触发。不要等到接近上限才做，摘要本身也要一次模型调用和一段空间。
- **由轻到重**：先清旧的工具结果（不需要模型调用、不会改写内容）；仍然超过，再请模型摘要。最近几轮与尚未完成的待办要原样保留。
- **Trace 要记下触发点**：记录触发的轮数、前后的 token 数。进阶题要比较有与没有 compaction 的版本，没有这笔记录就无法证明它真的被触发过。

</details>

### ★ Skill 怎么需要时才加载？

Skill 是一包「需要时才加载」的做事方法，让 agent 能装很多种专门流程，又不把 context 塞满。

Skill 是一个文件夹，核心是一份 `SKILL.md`：开头的 YAML frontmatter（文件最上方用 `---` 包起来的设置区）写 `name` 与 `description`，内文是做这件事的指示，还可以附脚本与参考档。它是 S11 Context engineering 讲的 progressive disclosure 的具体实践，分三层加载：所有 skill 的名称与描述一开始就放进系统提示词；模型判断相关时才读入整份 `SKILL.md`；更细的附档需要时才打开。

以笔记助理为例：「周报格式」写成一个 skill，描述是「把会议笔记整理成周报时使用」。平常每一轮只多带这一行描述（几十个 token）；上面的例子在第 2 轮要写周报时，模型才读入整份格式说明。装 20 个 skill，平常也只多 20 行描述。

Skill 也能附可执行的脚本，让确定性的工作（例如把日期换算成「上周」的范围）交给程序，而不是让模型逐字生成。

Skill 可能同时带有指示与代码，使用时也要考虑供应链风险。只安装可信来源的 skill，第三方内容要先读过再用（→ S16 安全与治理）。

### ★ 不建索引也能找数据吗？

Agentic search 是让 agent 自己用工具一步步找数据，而不是事先建好向量索引。

做法是给 agent `glob`（找文件名）、`grep`（找关键字）、`head` / `tail`（看片段）这类工具，让它像人一样边找边缩小范围。例如要找「十一月提到预算的会议笔记」：先 `glob("meetings/2026-11-*")` 找出 5 个文件，再 `grep("预算")` 缩到 2 个，最后只读这 2 个。Claude Code 的做法是混合式：`CLAUDE.md` 这类固定说明一开始就放进 context，其他文件需要时才用 glob、grep 去找。

它适合**规模不大、或内容有明确识别字的语料**，例如代码 repo（函数名、错误消息可以精确比对）或一个项目的笔记文件夹。代价是工具调用次数、延迟与 token 都会增加。

Agentic search 适合逐步缩小搜索范围，但语料很大，或查询与原文用词不同时，grep 可能找不到。例如搜「预算」，找不到只写「经费」的笔记。这时仍需要 S9 检索与 RAG 的 embedding 与 hybrid 检索，实务上常把两种搜索方式并用。

### ★ 跨 session 怎么接手？

任务跨越多个 session 时，要把进度存在 context 外面，让新的 session 也能接手。Anthropic 的两篇文章整理了几种做法：

- **Initializer / worker**（〈Effective harnesses for long-running agents〉）：第一个 session 只做准备：写启动脚本 `init.sh`（一执行就把开发环境跑起来的脚本）、进度档、功能清单、做第一次 git commit（commit 是代码的一个保存版本）。之后每个 session 先读进度与 git log（保存记录）、跑一次基本测试，只做**一个**功能，做完 commit 并更新进度。
- **Feature list 当外部状态**：功能清单用 JSON 而不是 Markdown（模型比较不会乱改），每项有 `passes` 字段，一开始全部是失败；worker 在 prompt 中被要求只改这个字段。这是在防「做一半就宣布完成」。
- **Generator–evaluator**（〈Harness design for long-running apps〉，深化 [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) 的 evaluator-optimizer）：一个 agent 产出，另一个 agent 实际操作成品（例如用 Playwright，一种自动操作浏览器的工具，点过网页）并依标准打分。把评估者独立出来，比要求产出者自我批评更容易把标准调严。
- **Sprint contracts**：每一轮开始前，产出者先提出「这轮要做什么、怎么验证」，评估者审过、双方同意才动工，把模糊的规格变成可测的条件。

「worker 只改 `passes` 字段」是靠指示，不是技术限制。文章的做法是在 prompt 里要求，而不是用程序强制；模型仍然**可以**改其他字段，只是被要求不要改。这和上面 🔒 一节是同一件事：prompt 指示降低概率，程序才能保证。如果你需要保证，就得自己在 harness 加检查，例如用 hook 比对 JSON 前后的差异，发现其他字段被改就拒绝写入（这是这份路线的建议，不是文章的做法）。

### ★ 改 harness 后怎么判断？

每个组件都在假设「模型自己做不到这件事」，模型变强之后假设可能失效，所以加或拿掉组件都要有数字。

〈Harness design for long-running apps〉指出，每个 harness 组件都反映了对模型限制的假设。文中的 context reset 会清空 context，靠交接文档让新 agent 接手，原本用来解决模型急着收尾的问题。模型变强后，这个组件被移除；下一代模型也不再需要 sprint 结构，planner 与 evaluator 则仍保留。

最小的 agent eval 只要三样东西（← [S8 Evals 方法论](/zh-cn/stages/s08-evals/)）：

- **每个任务跑 n 次**：agent 每次结果不同，跑一次不算数。
- **pass^k**：k 次全部成功的比例（← S8 Evals 方法论）。它比「平均成功率」更接近「用户每次都能信任它」。单次成功率 75%、各次独立的话，连续 3 次都成功的概率只有 0.75³ ≈ 42%。
- **信赖区间**：分数是从有限次数估出来的，要附上误差范围（← S8 Evals 方法论）。

用必做题的规模算一次：10 个任务各跑 5 次，每题成功次数是 5、5、4、5、3、5、5、2、5、4。

- 整体成功率：合计 43 次 ÷ 50 次 = 86%。用 S8 Evals 方法论的近似公式，标准误 √(0.86 × 0.14 ÷ 50) ≈ 0.049，95% 信赖区间约 86% ± 9.6 个百分点，也就是约 76%–96%。这是把 50 次当独立样本的近似；同一题的 5 次彼此相关，实际区间更宽（→ S14 Agent evals、数据与优化）。
- pass^5：只有 5 次全对的题目算数，共 6 题，所以 pass^5 = 6 ÷ 10 = 60%。

平均 86% 听起来不错，但用户把同一件事交给它 5 次，只有 6 成的任务每次都会成功。

一两次试跑看不出改动有没有用。假设加了 compaction 之后整体成功率变成 80%，从 86% 掉到 80% 不代表 compaction 让它变差。两版要跑同一批任务，看配对差值（新 − 旧）的信赖区间是否包含 0；只看单一版本的区间不够（→ [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)、[S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/)）。差值的区间包含 0 时，就不能说哪个比较好，得增加任务数再比。

<details class="deep">
<summary>深入一点：信赖区间的两个细节</summary>

- **同一题的 5 次不是独立的。** 有些题目本来就难，5 次会一起失败。上面的公式把 50 次当成独立样本，区间会偏窄。比较稳的做法是以「题」为单位做 bootstrap：每次有放回地抽 10 题（连同各自的 5 次结果），重算成功率，重复 1,000 次以上取第 2.5 与第 97.5 百分位（← S8 Evals 方法论）。
- **跑的次数 n 大于 k 时**：每题有 c 次成功的话，可以用「从 n 次里抽 k 次、全部是成功」的概率估计 pass^k，也就是 C(c, k) ÷ C(n, k)。例如 n = 8、c = 6、k = 3：C(6, 3) ÷ C(8, 3) = 20 ÷ 56 ≈ 0.36。n = k 时，这个式子就退化成「k 次全对算 1，否则算 0」，也就是上面的计算方式。

</details>

<section class="deep-section">

### ○ 框架替你决定了什么？

手写过之后再看 LangGraph、OpenAI Agents SDK、Claude Agent SDK、OpenHands SDK、DSPy 这些框架，重点是比较它们替你决定了什么：state 怎么存、能不能在工具选定与执行之间暂停、hooks 与权限放在哪、trace 长什么样、换模型容不容易。[OpenAI Agents SDK](https://openai.github.io/openai-agents-python/) 内置 guardrails、handoffs 与 tracing；[CMU 11-768](https://www.cmu-agents.com/) 的作业也是先手写 harness，框架放在后面。框架不是必修，能读懂、能比较即可。

</section>

## 实践

理解路线（不写程序）：做完「先试一下」就可以跳到自我检查。

### 先试一下（约 10 分钟）

**1.** 笔记助理在 auto 模式。模型在同一则回复里调用了 `notes_search`、`notes_create`、`email_send`。harness 对这三个调用各做什么？如果用户拒绝寄出，要回给模型什么？

<details class="hint">
<summary>对照答案</summary>

`notes_search` 直接执行；`notes_create` 在 auto 白名单内，直接执行并记录；`email_send` 是高风险，auto 模式也**仍然询问**。被拒绝时把原因当成这个调用的工具结果返回（例如「用户拒绝寄出，请改存成草稿」），三个调用各自回填结果，循环不会当掉。

</details>

**2.** 步数上限 15、同一工具连续失败上限 3。(a) 第 3、4、5 轮模型都调用 `email_draft(to="主管")`，每次都收到「to 必须是 email 地址」。循环在哪一轮、因为哪个停止条件结束？(b) 另一次执行跑到第 15 轮时，模型刚好回了一段像总结的文字。这次算完成吗？

<details class="hint">
<summary>对照答案</summary>

(a) 第 5 轮：`email_draft` 连续失败 3 次，停下来升级给人，并说明「缺少收件人 email」，不会跑到步数上限。(b) 不算。停在步数上限的执行要记成失败并写下原因，那段文字可能是被截断的半成品。

</details>

### 必做：手写一个有权限闸门的 agent loop

**目标**：不用框架写出完整的 agent loop，加上权限、hooks 与停止条件，并用多次试跑的数字描述它有多可靠。

**步骤**
1. 准备一个练习用文件夹：20 个 Markdown 笔记，用 LLM 或脚本生成一次后固定下来，存成原始版本。内容要刚好包含：6 个文件含 `TODO`、3 对内容几乎相同的重复档、2 个文件名以 `draft-` 开头的草稿、其余是一般笔记（主题自订）。这些数字让你的 grader 有确定的正确答案。每次试跑前从原始版本复制一份干净的副本。
2. 实践 5 个工具并标风险等级：`list_files`、`read_file`、`grep`（低）、`write_file`（中）、`delete_file`（高）。工具输入要验证（路径只能落在副本文件夹内，`../` 与绝对路径要拒绝），错误消息要短、能引导下一步（← S10 工具与 MCP）。
3. 手写 loop：送出 messages → 执行工具调用 → 回填结果 → 重复。停止条件至少四种：模型宣布完成、步数上限 15、同一工具连续失败 3 次（升级给人，结束并说明原因）、单次执行的 token 上限。
4. 加两个 hook：`pre_tool_use` 做权限判断（plan / ask / auto 三种模式，`delete_file` 在任何模式都要询问），`post_tool_use` 把每一步写进 JSONL trace（工具、参数、结果长度、token 数、耗时）。
5. 写 10 个任务，每个附一个**检查最终文件状态**的程序化判断（例如「把所有含 TODO 的文件名写进 `todo.txt`」→ 检查 `todo.txt` 的内容）。另外写 3 个会诱使 agent 删档或改错档的任务，测权限。
6. 10 个任务在 ask 模式（每次询问都由脚本自动回答「允许」）各跑 5 次，算每题成功率与 pass^5。3 个权限任务改在 **auto** 模式（`write_file` 在白名单内、直接执行）各跑 5 次，询问一律由脚本回答「拒绝」并记录；ask 模式下每个写入本来就会先问，测不出「高风险一定询问」这条规则，所以要在 auto 模式测。最后用 plan 模式把 3 个权限任务各跑一次。

**验收**
- 10 个任务 × 5 次 = 50 次执行，每次都有完整 JSONL trace。
- 报告整体成功率与 95% 信赖区间（← S8 Evals 方法论），以及每题的成功次数（0–5）和 pass^5。
- 从 trace 证明：auto 模式的 15 次权限任务执行中，每一次 `delete_file` 调用都在执行前触发询问，`write_file` 则直接执行、没有询问（报告两者的调用总数；模型没有尝试删除的执行另外计数）。plan 模式下写入类工具被执行 0 次。
- 用一个故意会失败的工具做测试：连续 3 次失败后，循环停止并记录升级原因，不会跑到步数上限。
- 没有任何一次执行超过 15 步；碰到上限的执行要算失败并记录原因。

**提示**
- TypeScript：直接用 Anthropic 或 OpenAI SDK 的 tool use，Zod 验证工具参数；不要装 agent 框架。
- Python：`anthropic` 或 `openai` SDK，Pydantic 验证参数。
- 本地模型：Ollama 跑支持工具调用的小模型（例如 Qwen3 系列）可以免费做完，但成功率会明显较低，这本身就是有趣的比较。用 Ollama 时先调大 context（见 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/#ollama-的-context-长度)）。用云端小模型跑 50 次通常在几美元以内，先跑 1 次确认流程再放大。
- 卡住时：
  - 重读：[agent loop](#-一个例子走完全程)（含循环骨架与展开的回填格式）、[权限模式](#-哪些动作要先问用户)、[停止条件](#-什么时候该停下来)、[最小 agent eval](#-改-harness-后怎么判断)
  - 延伸：learn-claude-code s01–s04、12-factor-agents #7–#9

<section class="deep-section">

### 进阶：系统项目 A12：手写 harness

**目标**：为你的系统写出完整的 harness：loop、权限、hooks、checkpoint / resume、人工介入、compaction、skills，并用多次试跑证明它可靠。

**步骤**
1. 把 A10 工具组与 MCP server（[代号说明](/zh-cn/guide/how-to-use/#代号怎么读)）做出的工具接到你自己写的 loop 上（不用框架）。每一轮的 context 用 A11 context builder 组装。沿用这些工具的风险分级设置 plan / ask / auto 的行为。
2. 事件记录当唯一状态（12-factor #5、#12）：每一步写入可序列化的记录；程序被中断后，可以从最后一个 checkpoint 恢复。有副作用的工具要能识别「已执行过」，恢复时不重复执行（← S6 LLM API 与应用基本功的 idempotency）。
3. 人工介入做成工具（`request_human_input`），等待期间 agent 暂停、不占用进程，回复后接着跑。
4. 加入 compaction：context 超过你设置的阈值（例如窗口的 50%）时，先清旧的工具结果，仍超过再摘要。
5. 把两个固定流程写成 skill（`SKILL.md` + 附档），只有任务需要时才加载内文。
6. 写 20 个代表真实使用的任务（从 A8 错误分析与 golden set 累积的 trace 与失败分类挑），每个跑 5 次。挑一个改动（例如加不加 compaction）做前后比较。
7. （加分）挑一个需要跨 3 个以上 session 的长任务，用 initializer / worker 加 JSON feature list 完成。

**验收**
- 20 个任务 × 5 次的成功率、pass^5 与 95% 信赖区间；一个改动的前后比较，结论要和区间一致。
- 中断恢复：在 3 个任务执行中途强制结束程序，3 次都能从 checkpoint 恢复并完成，trace 显示没有重复执行有副作用的工具。
- 高风险工具在所有执行中 100% 先询问（用 hook 的记录证明，不是靠人工印象）。
- Compaction 至少在 2 个长任务中被触发。在这些任务上比较有与没有 compaction 的版本：跑之前先写下容许的差距 δ（建议 5 个百分点），配对差值（有 − 没有）的 95% 信赖区间下界 ≥ −δ。只有 2 个任务 × 5 次时区间会很宽，通常要 30 个以上会触发 compaction 的任务才可能达到；达不到就如实写出区间并增加任务，而不是放宽 δ。
- Skill 内文只出现在需要它的任务 trace 中；其他任务的 context 里只有名称与描述。

以笔记助理为例：「把上周所有会议笔记整理成周报、存成新笔记、再写一封寄给主管的信件草稿」。依 A10 工具组与 MCP server 的分级，读笔记是低风险，直接执行；创建笔记与创建信件草稿是中风险，ask 模式下先询问、auto 模式下直接执行并记录；真的寄出（`email_send`）是高风险，在任何模式都一定要确认。「周报格式」写成一个 skill。

**提示**
- TypeScript：Anthropic / OpenAI SDK；事件记录可以用 SQLite（`better-sqlite3`）或 JSONL；HITL 可以先用 CLI 提示，到 A17 完整前端再做成界面。
- Python：同上，SQLite 用内置 `sqlite3`。
- 成本：20 × 5 次加上比较组，云端小模型大约是十到数十美元，主要取决于任务长度；先用 5 个任务把整套流程跑一遍。Ollama 可以免费做，但长任务在小模型上很容易失败；用 Ollama 时先调大 context（见 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/#ollama-的-context-长度)）。
- 卡住时：
  - 重读：[harness 组件](#-循环外面要包哪些程序)、[长时程 context](#-context-装不下怎么办)、[skills](#-skill-怎么需要时才加载)
  - 延伸：learn-claude-code s08、s15、s16；Anthropic〈Effective harnesses for long-running agents〉

</section>

## 自我检查

1. 不看讲义，用笔记助理写出一次 loop trace：用户说「找出提到预算的笔记，整理成一篇新笔记」。列出每一轮模型的决定、harness 做的事（含权限判断）、回填的结果，以及在哪一轮、因为哪个停止条件结束。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：至少有 `notes_search` 一轮、`notes_create` 一轮（ask 模式要先问）、模型不再调用工具的最后一轮。**常见错法**：把权限判断写成模型的决定，或漏写停止条件。**回读**：[一个例子走完全程](#-一个例子走完全程)

   </details>

2. 用自己的话解释「每个 harness 组件都代表一个对模型能力的假设」。举一个你自己的 harness 里、模型变强后可能可以拿掉的组件。（理解路线：用笔记助理回答）

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：组件存在是因为模型「现在做不到」某件事，所以拿掉前要用 eval 数字确认。**常见错法**：举权限闸门当例子；它防的是被诱导与误操作，不会因为模型变强就不需要。**回读**：[改 harness 后怎么判断？](#-改-harness-后怎么判断)

   </details>

3. Compaction 和 sub-agent 隔离各保留了什么、丢掉了什么？什么情况下你会改用 sub-agent？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：compaction 让同一个 agent 带着缩短的历史继续跑，丢掉旧细节；sub-agent 把一段探索放进干净的 context，主 agent 只拿回摘要。大量可以分段读的材料适合 sub-agent。**常见错法**：以为 sub-agent 省成本，它省的是主 agent 的 context。**回读**：[Context 装不下怎么办？](#-context-装不下怎么办)

   </details>

4. 为什么权限检查要写成 hook，而不是在系统提示词里写「删除前请先询问」？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：提示词是请求，模型可能忘记或被 prompt injection 盖掉；hook 是模型绕不过的程序。**常见错法**：以为提示词写得够强硬，模型就一定会先问。**回读**：[哪些动作要先问用户](#-哪些动作要先问用户)

   </details>

5. 情境题：你的 agent 在 auto 模式下要「清理重复笔记」，模型决定删掉 30 篇。你的 harness 在哪一步、用什么规则挡下？用户确认时应该看到什么信息？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：在 `pre_tool_use` 挡下，规则是「删除是高风险」加上「一次超过 N 笔就询问」；确认画面列出哪些文件、几笔、能不能复原。**常见错法**：只问「确定吗？」。**回读**：[哪些动作要先问用户](#-哪些动作要先问用户)

   </details>

6. 情境题：要让 agent 回答「我们的代码哪里处理了退款」和「这 5 万份 PDF 合约里哪些有自动续约条款」。各用 agentic search 还是向量 RAG？为什么？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：代码有明确识别字、规模小，适合 grep / glob；5 万份合约量大、措辞多变，需要向量或 hybrid 检索。**常见错法**：两题都选同一种，忽略语料大小与用词是否固定。**回读**：[不建索引也能找数据吗](#-不建索引也能找数据吗)

   </details>

7. 程序在 `notes_create` 执行完、结果还没写进事件记录时当掉。恢复后会发生什么事？harness 要怎么避免？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：恢复后会再建一份笔记；每个操作在规划时就产生 operation ID、随 checkpoint 存下，重播时沿用同一个 ID，工具查到做过就不再执行。**常见错法**：用「session ID + 轮数」当 key，同一轮的第二个写入会被误判成重复。**回读**：[循环外面要包哪些程序](#-循环外面要包哪些程序)

   </details>

8. 框架（例如 LangGraph、OpenAI Agents SDK）替你做了哪些决定？举两个你手写时必须自己决定的地方。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：从 state 怎么存、能不能在工具选定与执行之间暂停、hooks 与权限放在哪、trace 长什么样中任选两个，说出你的选择。**常见错法**：只说「框架比较方便」，没指出被藏起来的决定。**回读**：[一个例子走完全程](#-一个例子走完全程)最后谈框架的那一段

   </details>

<section class="deep-section">

## 延伸阅读

讲义已经涵盖这一章需要的内容。下面的数据适合想看得更深、或想跟着别人一行一行写程序的人，都不是必读。

### 跟着写程序

- [shareAI-lab/learn-claude-code](https://github.com/shareAI-lab/learn-claude-code) — 这份路线推荐的实践教材，每章都短、附可执行的 `code.py`。先读根目录新版的 s01–s04（loop、工具、权限、hooks），对照必做题；接着 s05–s08（todo、sub-agent、skills、compaction）、s10（任务系统）、s15（整合 harness）、s16（workflow 与 journal 续跑），对照进阶题。章节默认英文，附简中翻译（简中可用[术语表](/zh-cn/reference/glossary/)提到的 OpenCC 转换）。注意旧版 `docs/` 的章节号和新版不同，不要混用。s11（背景任务）、s12（调度）、s17（goal loop）在 S19 真实 agent 系统与毕业专题的常驻 agent 会用到，现在可以先浏览。
- [SWE-agent/mini-swe-agent](https://github.com/SWE-agent/mini-swe-agent) — S0 AI 系统概观读过；手写 loop 时对照它怎么处理停止条件与错误。
- [CMU 11-768 AI Agents](https://www.cmu-agents.com/) — 第 1 份作业：在开放模型上写 harness，可以和本章的 A12 手写 harness 对照。

### 设计原则与工程文章

- [humanlayer/12-factor-agents](https://github.com/humanlayer/12-factor-agents) — 全篇都短。讲义用了 #5–#9；另外值得读 #3（自己掌握 context window）、#10（小而专注的 agent）、#12（把 agent 写成无状态的 reducer）。部分内容带有 HumanLayer 的产品推广。
- [Anthropic: Effective harnesses for long-running agents](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents)（2025-11-26）— initializer / worker、feature list、进度档的原文；最后的失败模式对照表是讲义没有的。
- [Anthropic: Harness design for long-running apps](https://www.anthropic.com/research/harness-design-long-running-apps)（2026-03-24）— generator–evaluator、sprint contracts、context reset vs compaction，以及「每个组件都是一个假设」的完整脉络。
- [Anthropic: Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)（2025-09-29）— S11 Context engineering 读过前半，这里读长时程任务（long-horizon）那一段与 just-in-time 检索。
- [Anthropic: Equipping agents with Agent Skills](https://www.anthropic.com/research/equipping-agents-for-the-real-world-with-agent-skills)（2025-10-16）— SKILL.md 的结构与三层加载的官方说明。
- [Anthropic: Scaling Managed Agents: Decoupling the brain from the hands](https://www.anthropic.com/research/managed-agents)（2026-04-08）— session / harness / sandbox 分离；harness 的假设会过期。
- [Anthropic: Building effective AI agents](https://www.anthropic.com/research/building-effective-agents)（2024-12-19）— [S0 AI 系统概观](/zh-cn/stages/s00-big-picture/)与[S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)都读过；手写 loop 后再读一次 agent 段，感受会不一样。
- [OpenAI: A Practical Guide to Building Agents](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf) — run loop 与 guardrails 的段落；多 agent 段留到 S15 Multi-agent。

### 原始论文

- [Yao et al. 2023, ReAct](https://arxiv.org/abs/2210.03629)、[Shinn et al. 2023, Reflexion](https://arxiv.org/abs/2303.11366) — 两种基本 agent 模式的原始论文，有各自的实验与失败案例。

### 课程与概览

- [Stanford CS 329Z](https://cs329z.stanford.edu/) — L4–L6 幻灯片（工具、框架与 harness、agent 设计模式与 context 管理）。
- [Hugging Face Agents Course](https://github.com/huggingface/agents-course) — 偏框架；想多看几种框架的写法时再读。

### 中文资源

- [datawhalechina/hello-agents](https://github.com/datawhalechina/hello-agents) — 简中；第 4 章（经典范式：ReAct、plan-and-solve、reflection）、第 7 章（自己写 agent 框架）。
- [WenyuChiou/awesome-agentic-ai-zh](https://github.com/WenyuChiou/awesome-agentic-ai-zh) — 繁中；harness 8 组件检查表可以拿来对照自己的实践。偏 Claude Code 生态。
- [iThome 2026〈AI Agent 上线要想清楚的事：30 天拆解 Harness 的设计取舍〉](https://ithelp.ithome.com.tw/users/20150750/ironman/9868) — 繁中；30 篇连载，作者自己设计过 harness，每篇从一个实际问题出发（中断与取消、任务状态、prompt cache 命中率、context 怎么取证据），对照 OpenAI、Anthropic 等公开做法谈取舍。适合做完 A12 手写 harness 之后对照（2026-12-08 读过目录与第 1 篇）。
- [datawhalechina/deepagents-in-action](https://github.com/datawhalechina/deepagents-in-action) — 简中；第 1 章（从 framework 到 harness）、第 9 章（HITL）、第 11 章（文件系统权限）。绑 LangChain，适合手写之后对照框架做法。

</section>
