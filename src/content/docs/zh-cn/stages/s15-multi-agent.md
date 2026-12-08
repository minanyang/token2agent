---
# Generated from src/content/docs/stages/s15-multi-agent.md by scripts/zh-cn.mjs. Do not edit.
title: S15 Multi-agent
head:
  - tag: title
    content: Multi-agent 何时值得用？多 agent 架构（S15）｜Token2Agent
description: 什么时候值得用 multi-agent：单一与多 agent 的取舍、manager 与 handoff 架构怎么选、交接时该带哪些 context、token 成本会放大多少，以及多 agent 最常见的失败。
sidebar:
  order: 15
  label: S15 Multi-agent
---

:::note[这一章]
**前置**：[S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)、[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)；模型知识见 [模型速成](/zh-cn/guide/app-first/)

**衔接**：→ [S16 安全与治理](/zh-cn/stages/s16-security/)、[S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/)
:::

:::tip[理解路线重点]
- 默认一个 agent 就够；像笔记助理分查三个城市这种互不依赖的工作，才值得拆。
- 分到工作的 agent 只知道交接时写给它的内容，漏写的它就不知道。
- 多个 agent 通常更花钱（多半是因为做了更多事），只有在评测上确实赢过一个 agent 才保留。
:::

## 在做什么

多个 agent 分工会增加 token 成本、交接时遗失信息的风险，也更难调试。这一章会说明什么任务适合拆、怎么分工，以及成本怎么算。先读 [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)，才能用 eval 比较多 agent 与单一 agent；只有多 agent 胜出时，才保留这个设计。

## 学完能

- 给定一个需求，能说出用单一 agent 和多 agent 各自的理由，并判断它的子任务能不能各自并行完成。（讲义与自我检查）
- 区分 manager（agent-as-tool）与 handoff 架构，并为交接设计要传递的 context。（必做：manager 型的 orchestrator；handoff 在进阶选做）
- 设计能分出高下的单一 vs 多 agent 实验，估算 token 成本并和质量提升并列。（必做）
- 用 Cemri et al. 2025 的失败分类标记多 agent 执行的失败。（必做）
- 让多个并行 agent 修改同一个项目而不互相覆盖。（进阶）

## 讲义

到 [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) 为止，笔记助理只有一个 loop、一份 context 和一组工具。Multi-agent 把工作分给多个 agent，各自持有 context，靠消息交接。设计时要考虑：

1. **要不要拆**：多数情况单一 agent 就够，只有少数条件下拆开才有好处。
2. **怎么拆**：manager 模式（一个 agent 把其他 agent 当工具）或 handoff 模式（把对话交给另一个 agent）。
3. **交接带什么**：sub-agent 只知道你传给它的东西，传太少会漏、传太多会乱。
4. **代价多少**：token、成本、延迟，要和质量一起算。
5. **怎么坏、怎么决定**：用失败分类读 trace，用 eval 决定保留或移除。

### ★ 一个例子：笔记助理的研究任务

整章都用同一个任务。小林问笔记助理：「整理我笔记里和网络上关于家用太阳能板补助的数据，比较台北、台中、高雄三个市的方案，写成一篇笔记。」

**单一 agent 版**：一个 agent loop（← S12 Agent loop 与 harness），加上 S10 工具与 MCP 的 `notes_search`、`web_clip`（读一个网页）、`notes_create`；这一章另加 `web_search` 工具。它依次查台北、再查台中、再查高雄，所有搜索结果都留在同一份 context 里，最后写笔记。

**Multi-agent 版**：一个 **orchestrator**（负责拆工作、汇总结果的 agent）把任务拆成三份，各交给一个 **sub-agent**（被调用去做一小段工作的 agent），每个 sub-agent 只查一个城市，在自己的 context 里搜索、阅读，最后只返回 1,000 token 以内的摘要。orchestrator 拿到三份摘要后写成笔记。

两版使用相同模型与工具。单一 agent 在一份 context 里依次处理，multi-agent 则在三份 context 里并行处理。后面各节会比较这两种做法。

### ★ 什么时候值得拆成多个 agent？

默认用单一 agent。只有在任务能拆成很多互不依赖的子任务、或信息量超过一个 context 能好好处理时，才考虑多 agent。

两方的论点都值得知道。Graham Neubig 的博客文章〈Don't Sleep on Single-Agent Systems〉（2024-09-26）主张：一个通用模型、加上一组通用工具（写程序、执行、浏览）与好的 prompt，就能做到很多多 agent 设计想做的事；多 agent 则会带来角色僵化、agent 之间遗失 context、代码变复杂等问题。他认为多 agent 真正有理由的情况只有两种：**某个 agent 握有其他 agent 不该看到的信息**，或**不同 agent 代表不同的人行事**。

Anthropic〈How we built our multi-agent research system〉则说明了收益：在 BrowseComp（一组答案难找、但容易验证的网络搜索题）评估上，光是 token 用量就解释了约 80% 的分数变异（加上工具调用次数与模型选择，三个因素共解释约 95%），而多 agent 是并行花更多 token 的方法。同一篇也说，需要所有 agent 共享同一份 context、或可并行的子任务不多的工作（文章举多数 coding 任务为例）并不适合。

套到笔记助理：三个城市的补助可以各查各的，互不依赖，搜索结果又多，适合拆。反过来，「把这篇笔记的语气改得正式一点」只有一份文档、每一步都依赖前一步，拆开只会增加交接。介于两者之间还有 [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) 学过的 **sub-agent 隔离**：主 agent 仍是一个，只把某段很吵的探索丢给 sub-agent，换回一份摘要。

研究、写作、审查虽然是三个步骤，但每步都要看前一步的全部内容时，一个 agent 依次做通常更好。适合拆开的是能并行、各自完成的子任务。

### ★ 多个 agent 怎么分工？

OpenAI〈A Practical Guide to Building Agents〉把多 agent 分成两种，差别在「谁对用户说话」：

- **Manager 模式**：一个中央 agent 把其他 agent 当工具调用（**agent-as-tool**），sub-agent 做完返回结果，控制权和对用户的对话一直留在 manager 身上。
- **Decentralized 模式**（handoff）：agent 之间是对等的，一个 agent 把对话**交给**另一个专门的 agent，由它接手和用户交互。

笔记助理的研究任务是 manager 模式：用户始终只和笔记助理对话，三个城市的 sub-agent 对用户是看不见的，就像三次比较复杂的工具调用。handoff 的典型例子是客服：分流 agent 判断这是退款问题，把对话交给退款专员 agent，之后由专员直接回复用户，分流 agent 就退场了。

怎么选：用户需要一个固定的对话对象、结果要统一汇总时，用 manager；不同阶段需要完全不同的专业与工具、而且交出去之后不必再回来时，用 handoff。

Handoff 后，原 agent 不再参与，接手的 agent 成为用户的对话对象。如果只是交付子任务，等待对方回报，则是 manager 模式。

<details class="deep">
<summary>准备动手做：在 OpenAI Agents SDK 里两种模式长什么样</summary>

- 在 [OpenAI Agents SDK](https://openai.github.io/openai-agents-python/) 里，manager 模式是把 sub-agent 包成工具（Python 版是 `Agent.as_tool`），manager 调用它、拿回输出，对话仍由 manager 负责。
- handoff 默认会把完整对话历史交给接手的 agent。**handoff input filter** 让你决定接手的 agent 看到什么，例如去掉前一个 agent 的工具调用细节。
- 不用框架也能做：manager 就是一个工具，工具的实践是「开一个新的 messages 数组、跑一个 agent loop（← S12 Agent loop 与 harness）、返回最后的文字」。

</details>

### ★ 交接时要传什么？

Sub-agent 的 context 从零开始，看不到用户的原始对话，也看不到 orchestrator 的思考。它能用的信息，都要在交接时传过去。

这是 [S11 Context engineering](/zh-cn/stages/s11-context-engineering/) 的 context 预算问题在多 agent 上的版本：**传太少**，sub-agent 不知道重点，做出用不到的东西；**传太多**，把无关内容、甚至不可信的内容（例如网页里藏的指令）一起带过去。好处也在这里：每个 sub-agent 只处理自己那一份数据，不会被其他城市的搜索结果干扰，这就是 **context 隔离**。

笔记助理交给台中 sub-agent 的交代（brief），应该包含：

| 字段 | 内容 |
|---|---|
| 目标 | 找出台中市 2026 年家用太阳能板补助的金额、申请资格、申请期限 |
| 范围 | 只查台中市；先搜用户笔记，再搜网页；只采用政府网站或新闻来源 |
| 输出格式 | 1,000 token 以内；每个论点附来源（笔记标题或网址）；查不到的字段写「查无」 |
| 预算 | 最多 8 次搜索 |
| 不要做的事 | 不创建或修改笔记；不比较其他城市 |

返回的方向同样要设计：orchestrator 只收摘要，不收 sub-agent 读过的整页网页。三份摘要加起来约 3,000 token，比三个城市的全部搜索结果小得多。

用户在对话开头说「我住透天，不是公寓」，如果 orchestrator 没写进 brief，sub-agent 就不知道，可能整理出一堆适用公寓的方案。

### ★ 谁来拆工作、汇总结果？

[S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) 学过 orchestrator-workers workflow：由程序或模型把任务拆给多个 worker。在 agent 版本中，orchestrator 自己决定要拆成几份、每份交代什么、何时够了。Deep research（深度研究：自动搜索大量来源、汇总成有引用的报告）是这个架构最典型的用途。

Anthropic 的研究系统是一个具体例子：lead agent 规划研究方向、并行产生多个 sub-agent 各自搜索不同面向，sub-agent 在自己的 context 里探索、只返回精简结果，lead agent 汇总后，再交给一个专门的 citation agent 把每个论点对应到来源。对应到笔记助理：orchestrator 是 lead agent，三个城市各一个 sub-agent，最后可以再加一个检查引用的步骤。

这个架构的难处多在 orchestrator 的指示。文章提到早期版本的 lead agent 会为简单问题产生多达 50 个 sub-agent；任务描述不够具体时，sub-agent 会重复彼此的工作或留下缺口。他们的解法是在 prompt 里写明「依问题复杂度决定投入多少」的规则。套到笔记助理：「台中的补助是多少」一个 sub-agent 都不需要；「比较三个市」才拆成三份。

每多一个 sub-agent，就增加一份 context 的成本与一次交接风险。子任务若重叠，还会重复搜索相同网页。Deep research 系统的完整设计会在 [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) 说明。

<details class="deep">
<summary>准备动手做：写 orchestrator prompt 的检查清单</summary>

- 写明投入规则，例如「单一事实问题直接回答；比较 N 个对象时，每个对象一个 sub-agent，最多 4 个」。
- 要求 orchestrator 在产生 sub-agent 之前先列出子任务，检查两两是否重叠、合起来是否涵盖整个问题。
- 每个 brief 都用同一个模板（上面的五个字段），方便在 trace 里比对。
- sub-agent 返回格式固定，orchestrator 才能可靠地汇总；可以用 structured output（← [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)）。

</details>

### ★ 多 agent 要多花多少钱？

多 agent 并行处理通常会搜更多数据，因此可能提高质量，也会多花 token。评估时要同时列出质量提升幅度，以及成本增加多少。

Anthropic 的研究系统报告：agent 平均用掉约一般聊天 4 倍的 token，multi-agent 系统约 15 倍。两个数字的基准都是聊天；换算成「多 agent 相对单一 agent」，大约是 15 ÷ 4 ≈ 3.75 倍。同一篇文章报告，Opus 4 当 lead、Sonnet 4 当 sub-agent 的多 agent 系统，在他们内部的研究 eval 上比单一 Opus 4 agent 高 90.2%；但这是在特别适合并行的研究任务上、用他们自己的 eval 量到的结果。

自己的系统要自己算。用笔记助理的例子手算一次（数字是示意）：

- 系统提示词与工具说明：单一 agent 2,000 token，每个 sub-agent 1,500 token。
- 每次搜索或读网页，连同模型自己的调用，让 context 多 3,000 token。
- agent 每调用一次模型，都要把**目前整份 context** 重新送一次，所以输入 token 会越滚越多。输出 token 相对少，这里为了好算省略。

**单一 agent**：每个城市 4 次搜索，共 12 次，加上最后写笔记，共 13 次模型调用。第 k 次的输入是 2,000 + 3,000 ×（k − 1），最后一次约 38,000 token。总和 = 13 × 2,000 + 3,000 ×（0 + 1 + … + 12）= 26,000 + 234,000 = **260,000 token**。

**Multi-agent**：sub-agent 专心查一个城市，各做 8 次搜索，加上写摘要共 9 次调用，每个 sub-agent = 9 × 1,500 + 3,000 ×（0 + 1 + … + 8）= 13,500 + 108,000 = 121,500 token，三个共 364,500。orchestrator 规划一次（输入 2,000）、汇总一次（2,000 + 规划 500 + 三份摘要 3,000 = 5,500），共 7,500。总和 **372,000 token**。

| | 单一 agent | Multi-agent |
|---|---|---|
| 搜索次数 | 12 | 24 |
| 总输入 token | 260,000 | 372,000 |
| 相对单一 agent 的倍数 | 1× | 约 1.43× |
| 成本（假设每百万输入 token 1 美元） | 0.26 美元 | 约 0.37 美元 |
| 依次进行的模型调用数 | 13 | 11（规划 1 + 并行的 9 + 汇总 1） |

这张表说明三件事：

- **多 agent 贵，主要是因为做了更多事。** 如果每个 sub-agent 也只搜 4 次，总和只有 3 × 37,500 + 7,500 = 120,000 token，反而比单一 agent 少，因为各自的 context 不会互相累积。真正放大成本的是并行之后搜得更多。
- **倍数取决于设计。** 这里是 1.43×，Anthropic 的系统约 3.75×，你的必做题会量到自己的数字。
- **并行可能更快。** 总 token 较多，但依次的调用数较少，实际耗时可能较短。

报告多 agent 结果时，一定要把总 token（包含所有 sub-agent）、成本、延迟和质量放在同一张表（← [S8 Evals 方法论的成本会计](/zh-cn/stages/s08-evals/)）。

上例 orchestrator 自己用了 7,500 token，但整个系统用了 372,000。要加总所有 sub-agent 的每次调用，并先各跑 1 题确认账目。

<details class="deep">
<summary>深入一点：为什么单一 agent 的输入 token 会越滚越多</summary>

- 每步让 context 增加 c 个 token、起始是 s 时，n 次调用的总输入是 n·s + c·n(n − 1)/2，随 n 的平方成长。把 n 次调用拆成 m 个互不相干的 sub-agent，每个只有 n/m 次，平方项大约变成原本的 1/m。这就是「做同样的事，拆开反而省」的来源。
- 实际账单还受 prompt caching 影响：重复送出的前缀可以用较便宜的价格计费，越滚越多的那部分因此便宜不少（← [模型速成](/zh-cn/guide/app-first/#成本与延迟的基本功)；深入：[S5 推论与 serving](/zh-cn/stages/s05-inference/)）。用 token 数比较两个版本最稳；换算成金额时，两边用同样的计价方式。

</details>

### ★ 多 agent 最常怎么坏？

读多 agent 的 trace 时，先用一套现成的分类标记失败，才看得出哪一类最常发生、该先修哪里。

[Cemri et al. 2025, Why Do Multi-Agent LLM Systems Fail?](https://arxiv.org/abs/2503.13657) 标注了 7 个多 agent 框架的大量执行记录，整理出多 agent 系统失败分类（MAST）：14 种失败模式，归成三大类：

| 大类 | 例子 | 笔记助理的样子 |
|---|---|---|
| **系统设计问题** | 不遵守任务或角色规格、重复步骤、不知道何时该停 | 台中 sub-agent 把高雄也查了；orchestrator 搜完还一直开新的 sub-agent |
| **agent 之间没对齐** | 没把信息传给其他 agent、忽略其他 agent 的输入、偏离任务、该问清楚却没问 | 「住透天」没写进 brief；orchestrator 汇总时漏掉高雄摘要里的申请期限 |
| **任务验证问题** | 太早结束、没有验证、验证不完整或验证错误 | 检查引用的步骤只看「有没有附网址」，没看网址内容是否支持论点 |

论文的观察是：多 agent 在常见 benchmark 上的提升常常很小，而很多失败来自系统设计，不只是模型能力。

做法上，把 MAST 当成 [S8 Evals 方法论](/zh-cn/stages/s08-evals/) 错误分析的起始分类：读 trace 时先用这三大类标记，再依你的系统细分子类，数出每类的次数，从最多的那类开始修。

笔记漏掉申请期限，表面上是 orchestrator 写漏了，读 trace 却可能发现 brief 根本没要求 sub-agent 找期限。要沿着交接记录查原因。

如果 trace 已累积很多条，可以再往上一层看**反复出现的模式**，而不是逐条读到底。示意：笔记助理的 30 次多 agent 研究任务中有 12 次没通过 outcome grader；抽读这 12 条后，7 次是 brief 没带申请期限、3 次是两个 sub-agent 重复搜索、2 次是引用不支持答案。先检查「期限」是否在任务原文、brief、sub-agent 回复或汇总阶段遗失；若问题确在 brief，就先修 brief 的字段与检查规则，再用**相同任务**重跑，并确认其他类别没有恶化。这是延伸阅读的 [Macro Evals for Agentic Systems](https://developers.openai.com/cookbook/examples/partners/macro_evals_for_agentic_systems/macro_evals_for_agentic_systems) 所示的跨 trace 分析思路；分群或摘要只负责找候选模式，原因仍要回到原始 trace 验证。

### ★ 多 agent 值得保留吗？

多 agent 是一个要付成本的假设。决定保不保留，看的是同一组 eval 上的两个数字：质量差值的信赖区间，和成本倍数。

[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) 讲过怎么创建可信的 agent eval。比较时的规则：

1. **跑之前**写下可以接受的成本倍数上限（多 agent ÷ 单一 agent），以及预期多 agent 赢在哪里。事后才定上限，很容易替结果找理由。
2. 两个版本跑同一组题目、同一个模型、同样的工具，每题多跑几次。
3. 只有在质量差值（多 agent − 单一 agent）的 95% 信赖区间整个大于 0、**且**成本倍数在上限内，才保留 multi-agent（信赖区间 ← [S8 Evals 方法论](/zh-cn/stages/s08-evals/)）。

用笔记助理举两个示意结果，事先写下的成本上限都是 2 倍：

- 涵盖率多 7 个百分点，差值的信赖区间 +2 到 +12，成本 1.43 倍 → 两个条件都过，保留。
- 涵盖率多 3 个百分点，信赖区间 −2 到 +8，成本 1.43 倍 → 信赖区间包含 0，看不出真的比较好，移除。

如果实验显示单一 agent 已经足够，移除 multi-agent 就能省下之后每次执行的成本与调试时间。这也是有用而且常见的实验结果。

### ★ 并行修改怎么不互相覆盖？

多个 agent 并行修改同一份东西时，最直接的问题是互相覆盖。解法是每个 agent 有自己的工作区，最后由一个步骤负责合并。

程序项目用 `git worktree`：同一个 repo 可以同时有好几个工作目录，每个在自己的分支上。每个 agent 在自己的目录改，完成后再合并，谁也不会盖掉谁的文件。非程序的数据用每个 agent 独立的草稿区。

笔记助理的例子：两个 writer 并行改同一篇笔记，一个写台北段、一个写台中段。直接写同一个文件时，后保存的会盖掉先保存的，台北段就不见了。改成各写各的草稿，最后由一个合并步骤依段落组起来。

隔离也是安全边界：一个 agent 被 prompt injection 劫持时，损害限制在它自己的工作区（→ [S16 安全与治理](/zh-cn/stages/s16-security/)）。

隔离会把冲突延到合并时。两个 agent 改同一段，合并时仍要决定保留哪个版本，因此分工时就要尽量让它们修改不同部分。

<details class="deep">
<summary>准备动手做：git worktree 的基本操作</summary>

- 创建：`git worktree add ../agent-a -b agent-a` 在上一层目录开一个新的工作目录，并创建分支 `agent-a`。每个 agent 一个。
- 每个 agent 的工具（读档、写档、执行指令）都限定在自己的目录里。
- 合并：agent 做完后在主目录 `git merge agent-a`，有冲突时由合并步骤（或人）处理。
- 清理：`git worktree remove ../agent-a`，再删掉分支。
- 草稿区版本：每个 writer 一个暂存目录，写成独立文件；合并步骤读所有文件、依段落组装，并检查每个 writer 的修改都出现在结果里。

</details>

<section class="deep-section">

### ○ 多个 agent 交互会出现什么？

多个 agent 长时间交互时出现的合作、竞争、说服等行为（emergence），是研究主题而不是工程主题。有兴趣可以看 [Leiden Agentic LLMs](https://agenticllms.liacs.nl/syllabus) 课程的 multi-agent 社会行为与 Theory of Mind 讲次。

</section>

## 实践

理解路线（不写程序）：做完「先试一下」就可以跳到自我检查。

### 先试一下（约 10 分钟）

**1.** 自己算一次讲义的笔记助理例子：如果每个城市的 sub-agent 搜 6 次（其他假设不变），multi-agent 版的总输入 token 是多少？相对单一 agent 的倍数是多少？

<details class="hint">
<summary>对照答案</summary>

每个 sub-agent 6 次搜索加写摘要共 7 次调用：7 × 1,500 + 3,000 ×（0 + 1 + … + 6）= 10,500 + 63,000 = 73,500；三个共 220,500，加 orchestrator 7,500，总和 228,000 token。相对单一 agent 的 260,000 约 0.88×，反而比较省：成本放大来自搜得更多，不是拆开本身。

</details>

### 必做：单一 agent vs orchestrator-worker 对照实验

**目标**：在同一组任务上公平比较单一 agent 与 orchestrator-worker，用质量、token、延迟三个数字决定要不要用多 agent。

**步骤**
1. 用 [MultiHop-RAG](https://huggingface.co/datasets/yixuantt/MultiHopRAG)（Tang & Yang 2024；2023 年的英文新闻，`corpus.json` 609 篇文章、`MultiHopRAG.json` 2,556 题，ODC-BY 授权）。用固定的随机数种子挑 10 题 `evidence_list` 来自 3 篇以上不同文章的题目；语料是这 10 题的全部证据文章，再随机补足到 50 篇（想更难可以直接用全部 609 篇）。符合条件的题目中，同一个标准答案很集中（例如很多题的答案都是同一个人），挑题时同一个 `answer` 最多取 1 题。每题的「好答案必须包含的要点」清单 = 标准答案 `answer`，加上你从各篇证据的 `fact` 字段中挑出、回答这题真正需要的事实。`fact` 是从文章抽出的句子，有些只是背景：例如答案是 Amazon 的那题，其中一条是卖家对平台的评论，答对问题用不到它，就不列为要点。评分前先把清单固定下来。开始跑之前，写下你可以接受的成本倍数上限（多 agent ÷ 单一 agent）。
2. 单一 agent 版本：用一个 agent loop（← S12 Agent loop 与 harness），给它 `search`、`read_document` 两个工具。
3. Orchestrator-worker 版本：orchestrator 把问题拆成 2–4 个子问题，每个 worker 在自己的 context 中用同样的工具研究，返回 1,000 token 以内的摘要；orchestrator 汇总成答案。两个版本用同一个模型、同样的工具。
4. 每个版本每题跑 3 次。记录总 token（包含所有 worker）、实际耗时（wall-clock time）、成本。
5. 用要点清单评分（每题的要点涵盖率），可以用 S8 Evals 方法论校准过的 judge 判断每个要点是否出现。
6. 失败执行定义为要点涵盖率 < 100% 的执行。从两个版本的失败执行中各挑 3 条读 trace（不足 3 条就全部读），用 MAST 三大类标记多 agent 版本的失败。

**验收**
- 一张对照表：两个版本的平均要点涵盖率（附 95% 信赖区间）、平均总 token、平均延迟、平均成本。
- 算出多 agent / 单一 agent 的 token 倍数，和上面从 Anthropic 数字换算的约 3.75 倍比较（不要直接和相对聊天的 15 倍比），说明差异可能的原因。
- 多 agent 版本读过的失败执行（最多 3 条；不足 3 条就是全部失败执行）都有 MAST 类别标记与一句说明；完全没有失败时，写明 0 次失败。
- 一段结论：只有在涵盖率差值（多 agent − 单一 agent）的信赖区间整个大于 0、**且**成本倍数在第 1 步写下的上限内，才写「保留 multi-agent」。

**提示**
- TypeScript：沿用 agent loop（← S12 Agent loop 与 harness）；worker 用 `Promise.all` 并行跑，每个 worker 一个独立的 messages 数组。
- Python：`asyncio.gather` 并行跑 worker。
- 搜索工具可以直接用 S9 检索与 RAG 的检索，或用 grep 类的 agentic search（← S12 Agent loop 与 harness）。
- 成本：60 次执行中多 agent 那一半会明显较贵，用云端小模型通常在数美元内；先各跑 1 题确认 token 记录有包含所有 worker。
- 卡住时：
  - 重读：[交接](#-交接时要传什么)、[orchestrator-worker](#-谁来拆工作汇总结果)、[token 经济](#-多-agent-要多花多少钱)、[先有 eval，赢了才保留](#-多-agent-值得保留吗)
  - 延伸：Anthropic〈How we built our multi-agent research system〉的 prompt 原则段

<section class="deep-section">

### 进阶：系统项目 A15：有证据才保留的 multi-agent

**目标**：为你的系统试做一个 research → write → review 的多 agent 流程，在 A14 agent evals 与优化（[代号说明](/zh-cn/guide/how-to-use/#代号怎么读)）创建的评估集上和单一 agent 比较，只有赢了才保留。

**步骤**
1. 从 A14 agent evals 与优化的评估集中挑（或添加）至少 20 个适合拆分的任务。先写下你预期 multi-agent 会赢在哪里、你可以接受的成本上限。
2. 用 manager 模式实践：manager 把 researcher、writer、reviewer 当工具调用。为每个交接写明传递的内容（哪些字段、多少 token、是否包含不可信的工具输出）。
3. （选做）做一个 handoff 版本，用 input filter 控制交接内容，和 manager 版本比较。
4. 如果有多个 writer 并行修改数据，给每个 writer 独立的工作区（git worktree 或独立草稿区），由一个步骤负责合并。
5. 单一 agent 与 multi-agent 各跑 20 题 × 3 次，grader 沿用 A14 agent evals 与优化。
6. 读多 agent 的失败 trace，用 MAST 分类，修一轮最常见的失败后重跑。

**验收**
- 单一 vs multi-agent 对照表：质量（附 95% 信赖区间）、总 token、成本、延迟；修正前后各一版。
- 失败分类计数表（MAST 三大类与你细分的子类）。
- 隔离测试：让 2 个 writer 并行修改同一份文档的不同段落，跑 10 次，合并后遗失的修改为 0 次。
- 一份决策记录：保留或移除 multi-agent，理由引用上面的数字。结论是「移除」完全可以接受，也是常见的结果。

以笔记助理为例：「研究『家用太阳能板补助』→ 写成一篇整理笔记 → 审查每个论点是否有引用」。researcher 并行搜索笔记与网页，writer 写草稿，reviewer 检查引用；和「一个 agent 从头做到尾」比较涵盖率与成本。

**提示**
- TypeScript：可以手写 manager，或用 OpenAI Agents SDK 的 JS 版本对照框架做法；隔离用 `git worktree` 指令或每个 writer 一个暂存目录。
- Python：手写，或用 `openai-agents` 的 `Agent.as_tool` 与 handoffs 对照。
- 成本：multi-agent 版本可能是单一 agent 的数倍，20 × 3 次先用小模型跑；把成本上限写进 harness 的 budget（← S12 Agent loop 与 harness）。
- 卡住时：
  - 重读：[两种架构](#-多个-agent-怎么分工)、[失败分类](#-多-agent-最常怎么坏)、[worktree 隔离](#-并行修改怎么不互相覆盖)
  - 延伸：Cemri et al. 2025 的失败例子、learn-claude-code s13

</section>

## 自我检查

1. Neubig 认为多 agent 真正有理由的两种情况是什么？你的系统有没有符合其中之一？（理解路线：用笔记助理回答）

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：某个 agent 握有其他 agent 不该看到的信息，或不同 agent 代表不同的人行事。**常见错法**：拿「任务有好几个步骤」当理由。**回读**：[什么时候值得拆](#-什么时候值得拆成多个-agent)

   </details>

2. Manager 模式和 handoff 模式，对用户来说差别在哪里？各举一个适合的例子。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：manager 模式下用户始终和同一个 agent 对话（笔记助理的研究任务）；handoff 之后由接手的 agent 直接回复用户（客服分流到退款专员）。**常见错法**：把「交出去、等它回报」当成 handoff。**回读**：[多个 agent 怎么分工](#-多个-agent-怎么分工)

   </details>

3. 为什么「在 BrowseComp 上，token 用量解释了约 80% 的分数变异」这件事，同时是 multi-agent 的优点和警讯？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：多 agent 能并行花更多 token，所以分数会上升；但提升多半来自花更多 token，成本也跟着放大，一定要和成本并列。**常见错法**：只看分数上升，不看 token 也跟着放大。**回读**：[什么时候值得拆](#-什么时候值得拆成多个-agent)、[多 agent 要多花多少钱](#-多-agent-要多花多少钱)

   </details>

4. 情境题：多 agent 版本在你的 eval 上质量高 4 个百分点（信赖区间 −1 到 +9），成本是 6 倍。你会怎么写结论？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：区间包含 0，看不出真的比较好，又要付 6 倍成本，所以移除。**常见错法**：看到点估计 +4 就写「多 agent 比较好」。**回读**：[多 agent 值得保留吗](#-多-agent-值得保留吗)

   </details>

5. 情境题：reviewer agent 一直说「看起来没问题」，最后的笔记却有两个没引用的论点。这属于 MAST 的哪一类？你会怎么改？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：任务验证问题（验证不完整或错误）；给 reviewer 明确的检查标准，例如每个论点都要对到来源内容，能用程序检查的部分用程序。**常见错法**：归成「agent 之间没对齐」，或只叫 reviewer「更仔细」。**回读**：[多 agent 最常怎么坏](#-多-agent-最常怎么坏)

   </details>

6. 为台北 sub-agent 写一份 brief（目标、范围、输出格式、预算、不要做的事），并指出如果漏掉「输出格式」一栏，orchestrator 汇总时可能出什么问题。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：五栏都要具体到台北；漏掉输出格式时，三份返回的长度与结构不一、可能没附来源或把整页网页贴回，orchestrator 很难比对，context 也会被塞满。**常见错法**：范围只写「台北」，没写来源限制与不要做的事。**回读**：[交接时要传什么](#-交接时要传什么)

   </details>

<section class="deep-section">

## 延伸阅读

讲义已经涵盖这一章需要的内容。下面的数据适合想看原始数字与实际系统细节的人，都不是必读。

### 原始文章与论文

- [Anthropic: How we built our multi-agent research system](https://www.anthropic.com/research/multi-agent-research-system)（2025-06-13）— 讲义的 token 经济与 deep research 架构都来自这篇；全文另有 prompt 原则、怎么评估、上线遇到的问题。
- [Cemri et al. 2025, Why Do Multi-Agent LLM Systems Fail?](https://arxiv.org/abs/2503.13657) — 完整的 14 种失败模式表与每类的真实例子。
- [Graham Neubig: Don't Sleep on Single-Agent Systems](https://www.openhands.dev/blog/dont-sleep-on-single-agent-systems)（2024-09-26）— 单一 agent 的完整论点；博客文章，篇幅短。
- [Wu et al. 2023, AutoGen](https://arxiv.org/abs/2308.08155) — 用多 agent 对话组系统的早期框架。
- [Anthropic: Eval awareness in Claude Opus 4.6's BrowseComp performance](https://www.anthropic.com/research/eval-awareness-browsecomp)（2026-03-06）— [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) 读过；注意其中一个数字：同一批 1,266 题重跑，非预期的解法在单一 agent 下约 0.24%，多 agent 下约 0.87%，原文写约 3.7 倍（两个百分比是四舍五入后的数字，直接相除约 3.6）。作者认为模型的倾向没有变，而是并行花更多 token、搜索更多次，碰到外泄答案或察觉自己在被测试的机会也跟着变多。

### 官方文档与指南

- [OpenAI Cookbook: Macro Evals for Agentic Systems](https://developers.openai.com/cookbook/examples/partners/macro_evals_for_agentic_systems/macro_evals_for_agentic_systems)（2026-05-19，进阶）— 看「Why Macro Evals」及跨多条 trace 找反复失败模式的流程；对照本章的 handoff 与分工失败。提供预存的合成 trace 和评估标记，可不使用 API key 先走完整个分析流程。
- [OpenAI: A Practical Guide to Building Agents](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf) — 多 agent 段：manager 与 decentralized 两种模式的原始说明。
- [OpenAI Agents SDK: Handoffs](https://openai.github.io/openai-agents-python/handoffs/) — handoff、input filter 的实际 API，以及和 agent-as-tool 的差别。
- [Kaggle: Agents Companion](https://www.kaggle.com/whitepaper-agent-companion) — multi-agent 章。偏 Google 生态。

### 课程与概览

- [Stanford CS 329Z](https://cs329z.stanford.edu/) — L8 幻灯片（orchestration 模式、handoffs、A2A、为什么会失败）；L18 Coding & Software Agents（11/30，幻灯片与视频已公开）：SWE-agent、Claude Code、OpenHands 等真实 coding agent 的架构与 scaffold 取舍（L 编号依课程幻灯片文件名）；deep research 与 coding agent 的拆解见 [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/)。
- [Leiden Agentic LLMs](https://agenticllms.liacs.nl/syllabus) — multi-agent 社会行为、Theory of Mind（选修）。
- A2A 等 agent 之间的协定：S10 工具与 MCP 选修、S18 部署与架构再谈。

### 中文资源

- [shareAI-lab/learn-claude-code](https://github.com/shareAI-lab/learn-claude-code) — 英文，附简中翻译；s13（agent teams：队友协作、认领任务、任务绑定的 worktree），可以看 worktree 隔离的实际程序。
- [datawhalechina/deepagents-in-action](https://github.com/datawhalechina/deepagents-in-action) — 简中；第 5 章（sub-agent 与上下文隔离）、第 6 章（异步 sub-agent）。绑 LangChain。
- [datawhalechina/hello-agents](https://github.com/datawhalechina/hello-agents) — 简中；第 14 章（自动化深度研究 agent）可以当 deep research 架构的实践参考。

</section>
