---
# Generated from src/content/docs/stages/s19-capstone.md by scripts/zh-cn.mjs. Do not edit.
title: S19 真实 agent 系统与毕业专题
head:
  - tag: title
    content: 拆解 coding agent、deep research 与常驻 agent，做毕业专题（S19）｜Token2Agent
description: 拆解 coding agent、deep research、常驻个人 agent 三类真实系统的设计，再把自己的项目做成可上线、可评估、可辩护的常驻 agent，完成毕业专题。
sidebar:
  order: 19
  label: S19 真实 agent 系统与毕业专题
---

:::note[这一章]
**前置**：读讲义需理解 agent loop（← [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)）。必做题另需 [S8 Evals 方法论](/zh-cn/stages/s08-evals/) 的重复试跑与 pass^k 概念，以及基本 Git 操作与自动化测试能力；选 mini-SWE-agent 时还需能阅读 Python。必做题不需要系统项目的成果；毕业专题需要做完[系统项目](/zh-cn/projects/system-thread/) A6–A18

**衔接**：路线的终点；之后回到 [S0 AI 系统概观](/zh-cn/stages/s00-big-picture/)，挑一层往深处走
:::

:::tip[理解路线重点]
- 任何 agent 都能拆成同样的六块，看懂每块的取舍，就能比较不同产品。
- 流程事先知道的任务，固定流程常比让模型自己决定更便宜、更可靠。
- 笔记助理在背景常驻时，每次定时检查都要花钱，也多了被攻击的入口。
:::

## 在做什么

前面十八章分别介绍 AI 系统的各层，这一章看 coding agent、deep research 与常驻个人 agent 怎么组合它们。读这些设计时，要能解释哪些步骤用固定 workflow、哪些交给模型决定，以及为什么分成多个 agent，或要求人工核准。

毕业专题会把你的系统延伸成常驻 agent，并以五份工程证据交代上线能力（shippable）、测量方法（evaluable）与设计理由（defensible）。

只做必做题的读者，拆解完开源 coding agent 就完成这条路线。毕业专题 A19 是进阶题，需要先完成系统项目 A6–A18。理解路线则读完讲义、先试一下与自我检查即可。

## 学完能

- 读一条 trajectory，指出每一步落在六块地图（loop、工具、context、memory、evals、安全）的哪一块、对应哪一章。（讲义与自我检查）
- 说明 deep research 系统的 orchestrator-worker 与 citation 设计，以及它们的成本。（讲义与自我检查）
- 拿到任何一个开源 agent，画出它的六块并在代码里找到位置。（必做）
- 解释 Agentless 与 SWE-agent 为什么都能在同一个 benchmark 上有竞争力，以及这对「何时该用 agent」的意义。（必做）
- 设计常驻 agent 的调度、通知管道与主动行为，并控制它的成本与安全风险。（进阶）
- 交出一个常驻 agent 与五份工程证据：regression suite、infra 变因报告、trifecta 审核、harness ablation 笔记、架构文档。（进阶）

## 讲义

这一章会从六个面向分析三个真实系统，并沿用**笔记助理**来说明。它要修改自己的程序时，会用到 coding agent 的设计；帮你研究问题时，会用到 deep research；在你没打开界面时也能工作，则需要常驻 agent。最后再说明毕业专题的五份证据，以及判读它们的两个统计观念。

### ★ 怎么拆解任何 agent？

分析 agent 产品时，可以先拆成六个面向，对照前面各章的设计，再比较各产品的选择。

用相同的六个面向比较，比只列功能更容易看出差异。表中代号的读法见[代号说明](/zh-cn/guide/how-to-use/#代号怎么读)：

| 块 | 要问的问题 | 笔记助理的样子 | 对应章节 |
|---|---|---|---|
| Loop | 下一步由程序还是模型决定？什么时候停？ | 模型决定要不要再搜一次；最多 15 步 | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)（workflow）、[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) |
| 工具 | 模型能做哪些动作？界面怎么设计？ | `notes_search`、`notes_create`、`web_clip` | [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) |
| Context | 每一步模型看到什么？太长怎么办？ | 系统提示词、问题、搜到的 5 篇笔记；对话太长时做 compaction | [S9 检索与 RAG](/zh-cn/stages/s09-rag/)、[S11 Context engineering](/zh-cn/stages/s11-context-engineering/)、[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) |
| Memory | 跨 session 记得什么？ | 「用户偏好条列式」、时区 UTC+9 | [S13 Memory 与个性化](/zh-cn/stages/s13-memory/) |
| Evals | 怎么知道它变好或变坏？ | 50 题的 regression suite，每题跑 3 次 | [S8 Evals 方法论](/zh-cn/stages/s08-evals/)、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) |
| 安全 | 能碰哪些数据、能对外做什么、谁核准？ | 寄信草稿要人按送出；剪藏的网页一律当不可信输入 | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)（权限）、[S16 安全与治理](/zh-cn/stages/s16-security/) |

最快的拆法是从一条 trajectory 读起，也就是一次任务从头到尾的完整记录：每一次模型回应、每一次工具调用与结果。它的每一步都会落在某一块上。以笔记助理回答「上个月我记了哪些 RAG 的重点？」为例：

1. 加载系统提示词，加上记忆「偏好条列式」。→ context、memory
2. 模型调用 `notes_search(query="RAG", month="2026-10")`。→ loop、工具
3. 返回 5 篇笔记，其中 1 篇是剪藏的网页，hook 把它标成不可信内容。→ 安全
4. 模型判断数据够了，用条列式回答并附笔记链接，不再调用工具。→ loop 的停止条件
5. 这次的 trace 被抽样，之后可能变成 regression suite 的一题。→ evals

这六个面向不一定对应程序里的六个模块。同一段 compaction 程序既管理 context，也决定保留哪些内容，因此一列可以对应两章。缺少某项功能也值得记录，例如 mini-SWE-agent 没有 memory，也没有专用工具，都是设计上的取舍。

### ★ Coding agent 怎么设计？

Coding agent 是目前最成熟的 agent 类型。四个代表系统各自把六块中的一块推到极致，对照着看，最能看出「该让模型决定多少」。

它成熟是因为任务条件特别好：目标清楚（让测试通过）、反馈实时（编译器与测试马上指出错误），环境可以放进 sandbox，做错了丢掉重来。四个系统分别示范：

- **SWE-agent**（Yang et al. 2024）推的是工具这一块。它提出 agent-computer interface（ACI）（← [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/)）：给模型用的指令要像给人用的 UI 一样设计。例如文件查看器一次只显示 100 行并标行号、搜索结果限制笔数、编辑后立刻做语法检查，出错就拒绝这次编辑。这样比直接给模型一个 shell 效果好。你在 S0 AI 系统概观读过的 [mini-SWE-agent](https://github.com/SWE-agent/mini-swe-agent) 是另一个极端：约 100 行，只给 bash。
- **Agentless**（Xia et al. 2024）推的是 loop 这一块，而且是把它拿掉：完全不让模型决定流程，改用固定的三阶段 workflow：定位问题、产生修补、验证并挑选修补。模型只在每个阶段内做事，以很低的成本达到有竞争力的结果。
- **OpenHands**（Wang et al. 2024）是开放平台，重点在执行环境与安全：agent 在 sandbox 里用写程序的方式行动，每个动作与结果都记录成事件流式，方便重播与调试。
- **Claude Code** 把 harness 组件（← [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)）做成用户可以设置的界面：`CLAUDE.md`（项目记忆）、hooks（在工具调用前后执行的程序）、skills、sub-agent、权限模式。

用同一个 issue 对照 SWE-agent 和 Agentless。假设笔记助理的 repo 有一个 bug：「标签后面紧接全角标点时（`#读书心得，`），搜索 `#读书心得` 找不到这篇笔记」。

| | SWE-agent 式（模型决定流程） | Agentless 式（程序决定流程） |
|---|---|---|
| 找位置 | 模型自己搜 `tag`，打开 `parser.py`，卷到第 40 行 | 第 1 阶段：给模型 repo 结构，依次缩小到文件、函数、行号 |
| 改程序 | 模型编辑第 40–42 行，语法检查通过 | 第 2 阶段：一次产生 4 个候选修补 |
| 验证 | 模型决定跑测试，看结果，必要时再改 | 第 3 阶段：程序跑原有测试与重现测试，4 个剩 2 个，再挑一个 |
| 步数 | 看情况，可能 6 步也可能 30 步 | 固定 3 阶段 |

两种做法在 SWE-bench 这类 benchmark 上都有竞争力，原因在任务的形状：每题都是「一个 issue、一个 repo、测试决定成败」。结构事先知道，固定流程就涵盖得了，而且更便宜、更可预测、坏了也容易查是哪一阶段出错。这是 workflow vs agent（← [S0 AI 系统概观](/zh-cn/stages/s00-big-picture/)、[S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)）最好的实例：先用 workflow，任务真的需要时才把决定权交给模型。

固定 workflow 不够用的情况，是下一步要看前一步的结果才知道：要先把程序跑起来才能重现 bug、要读 log 才知道该改哪个模块、一个功能要改五个文件而顺序事先看不出来，或是 issue 本身写得不清楚、得先问人。

Benchmark 分数接近，成本与每次执行的稳定度仍可能差很多。稳定度可以用 pass^k 衡量，也就是 k 次都成功的比例（← S8 Evals 方法论）。自己的任务也可能与 benchmark 不同，必做题会在你选的 5 个任务上分别测量。

<details class="deep">
<summary>深入一点：spec-driven development 与 Claude Code 的设置点</summary>

- **Spec-driven development** 是和 coding agent 协作的一种方法：先写清楚要做什么、为什么做（spec），再转成技术计划、拆成任务，最后才实践并验证。GitHub 的 spec-kit 把这个流程做成工具。它的价值在于让「人的意图」成为可检查的文档，而不是散落在对话里；对照六块地图，spec 是一份每个 session 都会加载的 context，也是验收时的 eval 依据。
- **Claude Code 的设置点对应到哪一块**：
  - `CLAUDE.md` 在 session 开始时加载（context、memory）。
  - hooks 可以在工具调用前挡下或改写动作、调用后做检查或记录（安全、evals）。
  - skills 平时只露出名称与描述，需要时才加载全文（progressive disclosure，← S11 Context engineering、S12 Agent loop 与 harness）。
  - sub-agent 在自己的 context 里工作、只返回结果（context 隔离，← S12 Agent loop 与 harness）。
  - 权限模式决定哪些动作要先问人（← S12 Agent loop 与 harness）。

  官方的 Best practices 是一份「怎么跟 agent 协作」的指南，也能从中反推它的 harness 设计。
- **OpenHands 的「用写程序行动」**：与其定义几十个工具，不如让 agent 写一段 Python 或 bash 在 sandbox 里执行。动作空间变大，sandbox 与 egress 限制（← S10 工具与 MCP、S16 安全与治理）因此更重要。

</details>

### ★ 研究型 agent 怎么分工？

Deep research 系统回答需要大量搜索与整合的问题：一个 lead agent 拆题，多个 sub-agent 并行搜索，最后由专门的 citation agent 把结论对回来源。它能做得更广，代价是用掉多很多 token。

研究型问题面向多、每个面向都要搜很多次。全部塞进一个 agent，context 很快被搜索结果塞满（← [S11 Context engineering](/zh-cn/stages/s11-context-engineering/)），而且只能一个面向接一个做。Anthropic 在〈How we built our multi-agent research system〉（2025-06）公开了目前最完整的架构说明，用六块地图对照：

- **Loop 有两层**：lead agent 规划研究方向、决定派几个 sub-agent、看回报后决定够不够；每个 sub-agent 各自跑自己的搜索 loop。这是 [S15 Multi-agent](/zh-cn/stages/s15-multi-agent/) 的 orchestrator-worker。
- **Context 互相隔离**：每个 sub-agent 在自己的 context 里读几十页数据，只返回精简的结论给 lead agent（← S12 Agent loop 与 harness 的 sub-agent 隔离）。
- **专门的 citation agent**：lead agent 写完报告后，另一个 agent 逐一把论点对应到来源。让一个角色只做这件事，比要求写报告的 agent 顺便附出处可靠。
- **安全**：所有网页都是不可信输入（← S9 检索与 RAG、S16 安全与治理）。

以笔记助理为例：用户问「整理 2025 年以来 RAG chunking 的主要做法，和我笔记里的实验结果比较」。lead agent 拆成三个面向，分给三个 sub-agent：论文、工程博客、用户自己的笔记。三个 sub-agent 同时搜索，各返回一段约 300 字的摘要与来源清单；lead agent 汇总后写报告，citation agent 再把每句话对回笔记或网址。

成本要算清楚。Anthropic 的数字是：agent 平均用掉约一般对话 4 倍的 token，multi-agent 系统约 15 倍；这是他们系统上的平均值，你的系统要自己量。

值不值得用 multi-agent，问四个问题：答案的价值是否高过多出来的成本？问题能不能拆成互不依赖、可以并行的面向？数据量是否超过一个 context 装得下的范围？答错或漏掉的代价有多高？前两题的答案是否定的，单一 agent 通常就够了。

评估这类系统也难，因为研究报告常常没有唯一的标准答案。BrowseComp（Wei et al. 2025）用「很难找、但一找到就容易验证」的问题绕过这个困难：答案是一个短字符串，对错一比就知道，难的是找到它的过程。设计自己的 eval 时可以借用这个思路，例如笔记助理的题目「我第一次记下 GraphRAG 是哪一天？」，要翻很多笔记才找得到，但答案是一个日期，自动就能判断对错。

这里的 15 倍与 4 倍，都以一般对话为基准。决定是否采用 multi-agent 时，要和单一 agent 比较，约为 15 ÷ 4 ≈ 3.75 倍（← [S15 Multi-agent](/zh-cn/stages/s15-multi-agent/)）。

<details class="deep">
<summary>深入一点：orchestrator 的指示怎么写坏、又怎么修</summary>

- 同一篇文章提到，早期版本的 lead agent 会为简单问题产生多达 50 个 sub-agent；任务描述不够具体时，sub-agent 会重复彼此的工作或留下缺口。解法是在 prompt 里写明「依问题复杂度决定投入多少」的规则，并要求每个 sub-agent 的任务描述包含目标、输出格式、可用工具与范围边界（← S15 Multi-agent）。
- 研究可能跑很久，context 可能超过上限。lead agent 会先把研究计划写进 memory，context 被截断时还找得回来，这是 S12 Agent loop 与 harness 讲的 structured notes 的同一个想法。
- 同一篇文章报告的质量提升（多 agent 比单一 agent 在他们内部 eval 上高 90.2%），是在特别适合并行的研究任务、用他们自己的 eval 量到的（← S15 Multi-agent），不能直接套到别的任务。

</details>

### ★ 常驻 agent 多了什么？

常驻 agent 不等用户打开网页才工作，而是一直在背景执行，通过用户已经在用的管道交互。它没有新的魔法，只是在 loop 前面加上新的「触发来源」，结果把前面几章的难题都放大了。

以开源的 OpenClaw 为例，这类系统通常有几个组件（下面用本章的通用名称，各产品的叫法不同）：

- **Gateway**：一个长时间执行的进程（process），负责连接各种消息管道与 agent，并管理 session 与路由。
- **Channels**：用户接触 agent 的地方，例如聊天 app、email、webhook、桌面通知。每一个管道都是一个新的输入来源，也可能是新的不可信输入（← [S16 安全与治理](/zh-cn/stages/s16-security/)）。
- **Cron**：在精确时间触发的调度工作，例如每天早上八点的摘要。
- **Heartbeat**：定期唤醒 agent，让它自己检查有没有需要处理的事；没事就安静结束。OpenClaw 现在把这类定期检查做成一般的调度工作（见下方「深入一点」）。
- **Goal loop**：给 agent 一个目标，让它跨多轮持续工作，直到评估器判定达成、预算用完，或需要人介入为止（← [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) 的停止条件）。Goal loop 是本章的说法；OpenClaw 对应的功能叫 goal（绑在 session 上的目标，用 `/goal` 管理）。

对照六块地图：cron 与 heartbeat 是 loop 的新触发来源，channels 改变了安全这一块，goal loop 是加上停止条件与预算的 loop。以笔记助理为例：每天早上整理前一天的新笔记并寄出摘要（cron）；每 30 分钟检查有没有笔记提到即将到期的事项，有才提醒（heartbeat）；用户在聊天 app 说「把这个月的读书笔记整理成大纲」，agent 跨多轮工作直到完成（goal loop）。

成本要先算再决定间隔。每 30 分钟一次 heartbeat，一天 48 次，30 天 1,440 次。假设每次带 5,000 个输入 token、价格是每百万输入 token 3 美元（示意价格，忽略输出），一个月是 1,440 × 5,000 = 720 万个 token，约 21.6 美元。如果每次带的 context 随时间长到 20,000 个 token，就变成 2,880 万个 token、约 86.4 美元，是原本的 4 倍。省钱的常见做法是加一层便宜的过滤：先用规则或本地小模型查「有没有含到期日的新笔记」，有才调用云端模型。如果一天只有 6 次真的需要，一个月就从 1,440 次降到 180 次。

常驻把三个老问题放大：

- **长时间没人看着**：进程重启、provider 出错都会发生，所以状态要能恢复，这是 durable execution 与监控（← [S18 部署与架构](/zh-cn/stages/s18-deployment/)）。
- **主动发消息**：每则通知都消耗用户的注意力，要有通知预算、能延后或关闭某一类通知（← [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/)）。
- **三项全中**：lethal trifecta 指 agent 同时能读不可信内容、能访问私人数据、能对外发送（← S16 安全与治理）。笔记助理接上聊天 app 之后，任何人传来的消息都是不可信输入；它又读得到私人笔记、发得出消息，三项一次凑齐。

每次 heartbeat 都是一个完整的 agent turn，即使最后没有做任何事，模型调用也已经花钱，间隔越短成本越高。其他超支原因包括每轮 context 随时间变长（← S11 Context engineering，上面的例子）、多层失败重试叠加（← S6 LLM API 与应用基本功），以及 heartbeat 触发 goal loop 或一连串工具调用。

<details class="deep">
<summary>深入一点：heartbeat 与 cron 的分工还在变</summary>

- 各家产品对 heartbeat 与 cron 的分工不同，也还在调整。OpenClaw 已经把 heartbeat 并进一般的调度工作（automations）：旧版的 heartbeat 设置用 `openclaw doctor --fix` 转成可编辑的调度工作（2026-12-08 查阅 OpenClaw 文档）。设计自己的系统时，重点不是名称，而是分清楚「固定时间做固定的事」与「定期看看有没有事」两种触发，各自设预算。
- Goal loop 至少要有三种停止条件：评估器判定达成、预算（步数、token、金额）用完、连续失败达阈值时升级给人（← S12 Agent loop 与 harness）。只有第一种，坏掉时就会一路烧钱。
- 背景执行时没有人在画面前核准动作，所以高风险动作要改成「先排进待核准清单，下次用户上线时确认」，而不是自动放行（← S12 Agent loop 与 harness 的权限模式、S16 安全与治理）。

</details>

### ★ 怎么证明它能上线？

Demo 只能证明某一次跑得起来；系统要证明它能上线、能被测量、每个决定都有理由。常驻 agent 长时间没人盯着，能依靠的只有事先创建的证据。

毕业专题要交五份证据：regression suite（改动不会让已经能做的事坏掉）、infra 变因报告（分数变化是真的，不是环境杂讯）、trifecta 审核（新管道与调度没有开出新的攻击路径）、harness ablation 笔记（每个 harness 组件都有存在的理由），以及架构文档（能上线、出事时知道怎么办）。前三份与第五份大多是前面各章做过的事加上常驻组件；真正新的是判读分数的方式，需要两个观念。

<details class="hint">
<summary>怎么开始写：每份证据的最小格式</summary>

每份证据都先写这五行，写得出来就有初稿：

```text
问题：这份证据要回答什么？
做法：跑了什么、几个案例 × 几次、比较哪两版或哪个因素
数字：核心数字，附 95% 信赖区间或分布
结论：保留 / 移除 / 可以上线，以及依据哪个数字
限制：哪些情况没测到、下一步做什么
```

| 证据 | 「数字」那一行至少要有 |
|---|---|
| Regression suite | 案例数、pass^3、和 A18 多用户部署完成时的版本的配对差值区间与事先定的 δ |
| Infra 变因报告 | 同一 commit 5 次的分数分布宽度、改变一个因素后的差距 |
| Trifecta 审核 | 三项全中的组合数与对策、新管道 injection 测试修补前后的成功次数 |
| Harness ablation 笔记 | 任务数 × 试跑次数、配对差值的 95% 信赖区间 |
| 架构文档 | 7 天的执行、失败、恢复次数与每日成本、30 分钟讲解测试的结果 |

</details>

**第一，先量出杂讯有多大。** 同一个 commit（代码的一个保存版本）重跑，分数也会变，原因可能只是环境：工具 timeout、并行数、容器资源。[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) 提过，Anthropic 只改容器的资源设置，最宽松与最严格的设置之间成功率就差约 6 个百分点，并建议对低于 3 个百分点的差距保持怀疑。所以 infra 变因报告先在同一个 commit 上跑 5 次，看分数的分布有多宽；之后任何「变好了」的差距，都要比这个宽度大才算数。

**第二，同一批题目要做配对比较。** 比较两个版本时，让它们跑同一批案例，对每个案例算「新版减旧版」的差值，再算差值平均的 95% 信赖区间（← S8 Evals 方法论）。配对的好处是题目本身的难易度互相抵消，区间比两版各算一个区间窄得多。只有两版都能跑的案例才能配对：A18 多用户部署完成时的版本没有调度与通知，添加的常驻行为案例就无法配对，只能单独报 pass^3。

要证明新版「没有变差」，跑之前先写下容许的差距 δ，例如 5 个百分点；配对差值的 95% 信赖区间下界不低于 −δ，才算过关。δ 一定要事先定，看完结果再定就失去意义。

例子：ablation 拿掉 compaction，20 个任务 × 5 次试跑。保留时 100 次成功 82 次，拿掉后 79 次，差 −3 个百分点。假设对 20 个任务的差值做 bootstrap，得到配对差值的 95% 信赖区间是 [−7, +1]。区间包含 0，所以不能说 compaction 一定有帮助；但下界 −7 低于 −δ = −5，也不能说拿掉它没有影响。这时的合理决定是暂时保留，并增加任务数或试跑次数把区间缩窄，或者看成本：如果拿掉 compaction 每任务省下的钱很可观，值得多花一轮 eval 把答案弄清楚。

两版各自的信赖区间重叠，仍不能判定没有差别，也无法判定差距小于 δ。在同一批题目上比较，要看配对差值的区间是否包含 0。

<section class="deep-section">

### ○ 还有哪些 agent 领域？

Science agents、theorem proving、embodied agents 把 agent 用在科学发现、形式化证明、实体机器人上，各自有专门的环境与评估方法，不在本路线范围内。如果你有兴趣，可以从前面的 eval、harness、安全概念出发，再去读该领域的综述。

</section>

## 实践

理解路线（不写程序）：做完「先试一下」就可以跳到自我检查。

### 先试一下（约 10 分钟）

1. Trajectory 里有一步：「模型调用 `web_clip` 剪藏一个网页，hook 把返回的内容标成不可信。」这一步落在六块地图的哪两块？为什么一步会落在两块？

   <details class="hint">
   <summary>对照答案</summary>

   工具（模型执行一个动作）与安全（harness 决定这份内容能不能信）。六块是要问的问题，不是程序里的六个模块，同一步可以同时回答两个问题。

   </details>

2. Heartbeat 每 60 分钟一次，每次带 4,000 个输入 token，价格每百万输入 token 3 美元（示意价格，忽略输出）。一个月（30 天）多少钱？

   <details class="hint">
   <summary>对照答案</summary>

   24 × 30 = 720 次；720 × 4,000 = 288 万个 token；2.88 × 3 ≈ 8.64 美元。就算每次都「没事」，钱也照付。

   </details>

### 必做：拆解一个开源 coding agent

**目标**：实际执行一个开源 coding agent，把它的每个组件对应到你学过的概念，并量出它的稳定度与成本。

**步骤**
1. 选一个开源 coding agent。建议用 mini-SWE-agent（程序短，读得完）；有余力可以选 SWE-agent 或 OpenHands。
2. 准备 5 个任务，每个任务都要有能自动判断成败的测试。可重现的做法（和 SWE-bench 建题的方式相同）：
   - 选一个有测试、你看得懂的小型开源 repo（例如 2,000 行以内的 Python 或 TypeScript 函数库）。
   - 从它的 git history 找 5 个「修 bug 或加小功能，同时添加测试」的 commit。
   - 每个任务：checkout 到该 commit 的上一版，只把添加的测试档加回来（此时测试应该失败），把 commit message 或对应 issue 改写成任务描述。agent 让这些测试通过、且原有测试没有坏掉，就算成功。
   - 如果 history 里找不到 5 个，用同样格式自己补：先写测试、再拿掉实践。
3. 每个任务跑 3 次，记录是否成功、步数、token 数、成本、时间。
4. 读它的代码与一条完整的 trajectory，填一张拆解表：组件（loop、工具与 ACI、prompt、context 管理、停止条件、权限 / sandbox、错误处理、eval 方式等）、在代码的哪个位置、对应哪一章。
5. 写出它做的 3 个设计取舍，例如「它不给模型任何专用工具，只给 bash」，以及你认为各自的代价。其中至少一个和 Agentless 的固定三阶段 workflow 对照：在你的 5 个任务上，哪一种做法比较合适？

**验收**
- 一张 5 任务 × 3 次的结果表，含成功率、pass^3（3 次都成功的任务比例，← S8 Evals 方法论）、每任务的平均成本与时间。
- 拆解表 ≥ 10 列，每列都有代码位置（文件与行号，或函数名称）与对应的章。
- 3 个设计取舍，每个附一个你在 trajectory 中看到的具体例子；至少一个附上和 Agentless 的对照。

**提示**
- TypeScript：mini-SWE-agent 是 Python 项目，但你的任务 repo 可以是 TypeScript（例如一个有 Vitest 测试的小项目）；拆解表可以拿你自己写的 harness（← S12 Agent loop 与 harness）对照。
- Python：直接 `pip install` mini-SWE-agent，任务 repo 用 pytest。
- 成本：15 次执行，用中等模型约数美元；也可以接本地模型，但成功率会明显下降，记得在报告中注明。agent 的 prompt 加上指令输出很容易超过 Ollama 的默认 context，用 Ollama 时先调大 context（见 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/#ollama-的-context-长度)）。
- 卡住时：
  - 重读：[怎么拆解任何 agent？](#-怎么拆解任何-agent)、[Coding agent 怎么设计？](#-coding-agent-怎么设计)
  - 延伸：SWE-agent 论文的 ACI 设计段、Claude Code 官方 best practices

<section class="deep-section">

### 进阶：系统项目 A19（毕业专题）：把你的系统做成常驻 agent

**目标**：把你的系统延伸成常驻 agent，并交出五份可供审查的工程证据。

**这个专题是什么**：把你从 S6 LLM API 与应用基本功一路做到 S18 部署与架构的系统，延伸成一个不用人打开也会工作的常驻 agent。它会按调度执行任务、主动发现需要处理的事、通过至少一个管道通知用户，并在有限的权限与预算内追求目标。如果你的主题真的不适合常驻（例如本质上是一次性的分析工具），可以改做另一种「真实系统延伸」：让它成为一个能维护自身 repo 的 coding agent、加上 deep research 模式，或接入一个真实的外部工作流程。五份交付物的要求不变。

**为什么是这五份交付物**：常驻 agent 的特点是长时间没有人盯着它。这时你唯一能依靠的，是事先创建的证据。

| 交付物 | 证明什么 | 用到哪些章 |
|---|---|---|
| Regression suite | 改动不会让已经能做的事坏掉（evaluable） | [S8 Evals 方法论](/zh-cn/stages/s08-evals/)、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) |
| Infra 变因报告 | 分数的变化是真的，不是环境杂讯（evaluable） | [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) |
| Trifecta 审核 | 添加的管道与调度没有开出新的攻击路径（defensible） | [S16 安全与治理](/zh-cn/stages/s16-security/) |
| Harness ablation 笔记 | 每个 harness 组件都有存在的理由（defensible） | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) |
| 架构文档 | 它能上线、能扩充、出事时知道怎么办（shippable） | [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/)、[S18 部署与架构](/zh-cn/stages/s18-deployment/) |

**步骤**
1. **常驻组件**：至少一个 cron 调度任务、一个 heartbeat 或事件触发的主动检查、一个通知管道（email、聊天 app、webhook 或桌面通知择一）、一个有停止条件与预算上限的 goal loop。状态要能在进程重启后恢复（← S12 Agent loop 与 harness、S18 部署与架构）。
2. **主动行为设计**（← S17 产品与 AI UX）：定义通知预算、什么情况值得打扰用户，以及用户怎么延后或关闭某一类通知。
3. **Regression suite**：至少 50 个案例，涵盖原本的功能与添加的常驻行为（例如「没有新事件时不应该发通知」），每个案例跑 3 次，接进 S18 部署与架构的 CI/CD pipeline。
4. **Infra 变因报告**：在同一个 commit 上把整套 suite 跑 5 次，报出每次的分数与变异；再改变一个基础设施因素（例如工具 timeout、并行数、模型的 region 或版本），看分数变化是否超出这个变异范围。
5. **Trifecta 审核**：重做 S16 安全与治理的审核，把新的管道、调度触发、背景执行都纳入，并修补新出现的三项全中组合。
6. **Harness ablation**：拿掉或替换一个 harness 组件（例如 compaction、某个 hook、planning 步骤、某个 skill），在 ≥ 20 个任务 × 5 次试跑上比较，附配对差值的 95% 信赖区间。
7. **连续运作**：让它实际运作至少 7 天，记录执行次数、失败次数、恢复次数、发出的通知数、用户对通知采取行动的比例，以及总成本。
8. **架构文档**：整合 A18 多用户部署写的架构文档，加上常驻组件、7 天的运作数字、已知限制、下一步。

**验收**
- Regression suite ≥ 50 个案例，在 CI/CD pipeline 中执行，报出 pass^3 与 95% 信赖区间。配对比较只用两版都能跑的案例：在原本功能的那部分案例上，最后一版不低于 A18 多用户部署完成时的版本（跑之前先写下容许的差距 δ，例如 5 个百分点；配对差值的 95% 信赖区间下界不低于 −δ）；那一版没有调度与通知，添加的常驻行为案例无法配对，单独报 pass^3。
- Infra 变因报告：同一 commit 5 次的分数分布，以及至少一个基础设施因素的影响；结论说明多大的分数差异才算「真的变好或变差」。
- Trifecta 审核涵盖所有新管道与调度；每个三项全中的组合都有对策；至少 1 个针对新管道的 injection 测试，修补后 5 次试跑中成功 0 次。
- Ablation 笔记：至少 1 个组件，20 任务 × 5 次，结论附配对差值的 95% 信赖区间，并说明「保留 / 移除」的决定。
- 7 天运作记录：无人介入下的自动恢复次数、通知数与采取行动比例、每日成本；中途若有需要人工修复的事故，附一份简短的 postmortem。
- 架构文档能让一位没看过代码的工程师，在 30 分钟内说出系统的主要组件、数据流、信任边界与回滚方式（找一个人实际试）。

以笔记助理为例：每天早上整理前一天的新笔记并寄出摘要（cron）；每 30 分钟检查一次有没有笔记提到即将到期的事项，有才提醒（heartbeat）；用户在聊天 app 说「帮我把这个月的读书笔记整理成一份大纲」，agent 会跨多轮工作直到完成（goal loop）。新的管道代表任何人传到这个聊天 app 的消息都是不可信输入，trifecta 审核要重新评估。

**提示**
- TypeScript：调度可用 node-cron 或系统的 launchd / systemd timer；通知管道最简单的是 Telegram Bot API、Slack incoming webhook 或 email；durable 状态可以沿用 S18 部署与架构的数据库或 checkpoint。
- Python：APScheduler 或系统调度；Temporal 的 Python SDK 适合长时间任务；通知同上。
- 成本（eval）：regression suite 跑一轮是 50 × 3 = 150 次 agent 执行；infra 变因报告在同一 commit 上共跑 5 轮，上面那一轮之外另跑 4 轮（4 × 150 = 600 次），再加改变因素后重跑 1–5 轮（150–750 次），共 750–1,350 次；ablation 2 × 20 × 5 = 200 次。合计约 150 + 750–1,350 + 200 = 1,100–1,700 次 agent 执行，还不含 CI 上每个 PR 的 suite。先用 S8 Evals 方法论的成本会计估出每次执行的平均成本再乘上去；流程先用小模型或本地模型跑一遍，最后才用正式模型跑；用 Ollama 时先调大 context（见 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/#ollama-的-context-长度)）。
- 成本（常驻）：heartbeat 每次都是一次完整的模型调用。先算好「每天几次 × 每次成本」，再决定间隔；可以让第一层检查用规则或本地小模型，需要时才调用云端模型。
- 卡住时：
  - 重读：[常驻 agent 多了什么？](#-常驻-agent-多了什么)、[怎么证明它能上线？](#-怎么证明它能上线)；你自己在 S16 安全与治理、S18 部署与架构写的文档
  - 延伸：learn-claude-code 的 s11（背景任务）、s12（调度）、s17（goal loop）课；Anthropic〈Infrastructure noise in agentic coding evals〉

**提醒**：7 天的连续运作期间，每天只需要花少量时间检查。

</section>

## 自我检查

1. 用自己的话解释：Agentless 用固定 workflow 就能有竞争力的成绩，这是否代表 agent 没有必要？什么样的任务会让固定 workflow 不够用？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：不代表；benchmark 的任务形状固定，固定流程才涵盖得了。下一步要看前一步结果才知道时（要先重现 bug、读 log、issue 不清楚），workflow 就不够。**常见错法**：以为 benchmark 分数高就代表真实任务也适合固定流程。**回读**：[Coding agent 怎么设计？](#-coding-agent-怎么设计)

   </details>

2. Deep research 系统用的 token 约是一般对话的 15 倍、单一 agent 的约 3.75 倍（← S15 Multi-agent）。给你一个新的研究型需求，你会用哪些问题判断值不值得用 multi-agent 架构？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：答案价值是否高过成本、能否拆成互不依赖的并行面向、数据量是否超过一个 context、答错或漏掉的代价；前两题否定时单一 agent 通常就够。**常见错法**：觉得多 agent 一定比较强，不算成本。**回读**：[研究型 agent 怎么分工？](#-研究型-agent-怎么分工)

   </details>

3. 情境题：你的常驻 agent 每 30 分钟执行一次 heartbeat，一个月的账单是预期的 4 倍。列出三个可能原因，以及各自的调查方法。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：每次带的 context 随时间变长、失败重试层层叠加、heartbeat 触发了 goal loop 或一连串工具调用；从 trace 比较每次的 token 数、重试次数与工具调用数。**常见错法**：只怪模型单价变贵，没看每次执行的 token 数。**回读**：[常驻 agent 多了什么？](#-常驻-agent-多了什么)

   </details>

4. 你的 ablation 显示拿掉 planning 步骤后，20 个任务 × 5 次的成功率从 88% 降到 84%（差 −4 个百分点），两版各自的 95% 信赖区间互相重叠。你会保留还是移除这个组件？还需要什么信息？（提示：区间重叠能说明差值吗？见「怎么证明它能上线？」一节的配对比较）

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：两版各自的区间重叠说明不了差值，要看配对差值的区间有没有包含 0、下界有没有低于 −δ。**常见错法**：看到重叠就说「没差，移除」。**回读**：[怎么证明它能上线？](#-怎么证明它能上线)

   </details>

5. 情境题：有人说「我的 agent demo 跑得很好，可以上线了」。根据毕业专题的五份交付物，你会问他哪五个问题？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：五个问题各对应一份证据：改动会不会弄坏旧功能、分数变化是不是杂讯、有没有三项全中、每个 harness 组件有没有理由、出事时怎么回滚。**常见错法**：只交一次成功的 demo 当证据。**回读**：[怎么证明它能上线？](#-怎么证明它能上线)

   </details>

6. 挑笔记助理（或你自己的系统）的一个功能，例如「每天早上寄摘要」，照六块地图说出它的 loop、工具、context、memory、evals、安全各是什么，各对应哪一章。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：六块都要填，「没有」也算一种选择；例如每天寄摘要的 loop 由 cron 触发，安全要看寄信是否要人核准。**常见错法**：把没有的块空着不写。**回读**：[怎么拆解任何 agent？](#-怎么拆解任何-agent)

   </details>

7. 不看讲义，画出一个研究问题在 deep research 系统里从 lead agent 到 citation agent 的流程，标出哪些步骤并行执行、哪些 context 互相隔离。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：lead agent 拆题 → 多个 sub-agent 并行搜索、各自的 context 隔离、只返回摘要 → lead agent 汇总 → citation agent 对回来源。**常见错法**：让 sub-agent 把完整搜索结果全塞回 lead agent。**回读**：[研究型 agent 怎么分工？](#-研究型-agent-怎么分工)

   </details>


<section class="deep-section">

## 延伸阅读

讲义已经涵盖这一章需要的内容。下面的数据适合想看原始设计、或想跟着别人实践的人，都不是必读。

### 官方文档与工程文章

- [Best practices for Claude Code](https://code.claude.com/docs/en/best-practices)（官方文档）— 一个成熟 coding agent 的实际使用方式，可以从中反推它的 harness 设计；做必做题时拿来对照拆解表。
- [Anthropic: How we built our multi-agent research system](https://www.anthropic.com/research/multi-agent-research-system)（2025-06-13）— deep research 的完整架构、prompt 设计原则与踩过的坑，比讲义的摘要多很多细节。
- [Anthropic: Infrastructure noise in agentic coding evals](https://www.anthropic.com/research/infrastructure-noise)（2026-02-05）— 毕业专题 infra 变因报告的方法来源，有完整的实验设置（← S14 Agent evals、数据与优化）。
- [OpenClaw 文档](https://docs.openclaw.ai/) — 常驻个人 agent 的 gateway、channels、自动化设计；讲义只用到组件名称，实践细节在这里。

### 原始论文

- [Yang et al. 2024, SWE-agent: Agent-Computer Interfaces Enable Automated Software Engineering](https://arxiv.org/abs/2405.15793) — ACI 的设计原则与 ablation，看每个界面设计各贡献多少。
- [Xia et al. 2024, Agentless](https://arxiv.org/abs/2407.01489) — 三阶段 workflow 的完整细节与成本数字；和 SWE-agent 对照读。
- [Wang et al. 2024, OpenHands](https://arxiv.org/abs/2407.16741) — 开放平台的架构：事件流式、sandbox、用写程序行动。
- [Wei et al. 2025, BrowseComp](https://arxiv.org/abs/2504.12516) — deep research 的评估：题目怎么出、怎么确保「难找但好验证」。

### 工具

- [github/spec-kit](https://github.com/github/spec-kit) — spec-driven development 的工具与流程，从 spec 到任务清单的实际模板。

### 课程

- [Stanford CS146S The Modern Software Developer](https://themodernsoftware.dev/) — 和 coding agent 协作的完整课程。
- [Stanford CS 329Z](https://cs329z.stanford.edu/) L18 Coding & Software Agents（11/30）与 L19 Proactive Agents（12/2），幻灯片与视频都已公开；编号依课程幻灯片文件名。

### 中文资源

- [shareAI-lab/learn-claude-code](https://github.com/shareAI-lab/learn-claude-code) — 英文，附简中翻译；s11（背景任务）、s12（cron）、s17（goal loop）正好对应常驻 agent 的组件，有逐步的代码。
- [datawhalechina/hello-agents](https://github.com/datawhalechina/hello-agents) — 简中；ch13–15 的综合案例章节与 ch16 的毕业设计。

### 走完之后

- Science agents、theorem proving、embodied agents：各领域的专门 benchmark 与环境。
- Agentic RL（← S14 Agent evals、数据与优化的选修）：用你在毕业专题累积的 trace 与 regression suite 当训练环境，回到[模型项目](/zh-cn/projects/model-thread/)把小模型训练成你系统的专用 agent。
- 回到 [S0 AI 系统概观](/zh-cn/stages/s00-big-picture/)，挑一层你觉得最薄弱的往深处走。

</section>
