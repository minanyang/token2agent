---
# Generated from src/content/docs/stages/s11-context-engineering.md by scripts/zh-cn.mjs. Do not edit.
title: S11 Context engineering
head:
  - tag: title
    content: Context engineering 教学：预算与缓存（S11）｜Token2Agent
description: Context engineering 教学：决定一次调用该放什么进 context，怎么排序、截断与摘要、订出 token 预算，认出 context 失效的类型，并用 prompt caching 省下成本与延迟。
sidebar:
  order: 11
  label: S11 Context engineering
---

:::note[这一章]
**前置**：[S9 检索与 RAG](/zh-cn/stages/s09-rag/)、[S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/)；prompt caching 的原理见模型速成的〈[KV cache](/zh-cn/guide/app-first/#kv-cache以及为什么输出-token-比较贵)〉（深入：[S5 推论与 serving](/zh-cn/stages/s05-inference/)）

**衔接**：→ [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)（长时间运作的 context 管理）、[S13 Memory 与个性化](/zh-cn/stages/s13-memory/)
:::

:::tip[理解路线重点]
- 每次调用都要决定放什么进去：各部分编预算，超出就截短或摘要。
- 放越多不一定越好：太长会漏看、被干扰，而且不会报错。
- 不变的内容放前面、会变的放后面，重复的开头就能用缓存省钱。
:::

## 在做什么

系统提示词、工具定义、检索结果、工具输出和对话历史，都要放进 context。Context engineering 要决定每次调用放哪些内容、各放多少，以及排列顺序。这一章会说明怎么分配 token 预算、内容太多为什么会影响质量、超出预算时怎么截断与摘要，以及怎么排序才能拿到 prompt caching 的折扣。

这一章处理单次调用的 context 组装。Agent 跑很多轮、context 越积越长时，要用到 compaction、reset 或 sub-agent 隔离，这些做法放在 S12 Agent loop 与 harness。

:::note[按问题找内容]
- Context 的 token 预算怎么分配？看[各区块的预算分配](#-context-怎么分配预算)。
- 为什么数据塞越多，回答反而越差？看 [Lost in the Middle 与 context rot](#-为什么放越多反而越差)。
- 超过预算时先砍什么？看[裁切的优先级](#-超出预算时怎么砍)。
- Prompt 要怎么排才能用到 prompt caching、省下成本？看[为缓存安排顺序](#-怎么排序才能吃到缓存)。
:::

## 学完能

- 能列出一次调用的 context 有哪几部分、依什么顺序排，并说出超出预算时先砍哪一块、为什么。（讲义与自我检查）
- 能从 trace 认出 context 失效的类型，并提出对应的修法。（讲义与自我检查；必做会亲眼看到长度与位置的影响）
- 把 context 排成对 prompt caching 友善的顺序，并量到缓存命中率。（必做）
- 画出「context token 数 vs 质量」的曲线。（必做；用它决定预算在进阶）
- 量出各部分的 token 数并订出预算。（进阶）

## 讲义

每次调用模型之前，**context builder** 会收集可用的材料，量出各部分的 token 数，把超过预算的内容截断或摘要，再依固定顺序排好送出。组装时要决定几件事：

1. 有哪些部分、各给多少预算。
2. 为什么不能全部塞进去（长 context 的退化）。
3. 系统提示词写多细，数据要预先放还是让模型自己取。
4. 超出预算时怎么砍。
5. 怎么排序，让 prompt caching 生效。

整章以笔记助理收到一个请求为例。

### ★ Context 怎么分配预算？

Context 的各部分要分别编预算。每多放一些内容，都会增加成本与延迟（← [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)），也会分走模型的注意力。

一次调用的 context 通常包含：**工具定义**（每个工具的名称、说明、参数 schema，← S10 工具与 MCP）、**系统提示词**、**检索结果**（← S9 检索与 RAG）、**工具结果**（模型前一步调用工具拿回来的内容）、**对话历史**、**记忆**（跨对话记住的用户偏好，→ S13 Memory 与个性化），以及用户这一次的输入。上下文窗口的上限把输出也算在内，所以还要替回答预留空间。

Anthropic 用 attention budget（注意力预算）来描述这个限制。模型读 context 时能分配的注意力有限，每多一个 token，都会稍微稀释其他 token 的影响力。目标是用尽可能少、又与任务相关的 token，提高得到预期结果的机会。

小林对笔记助理说：「上次和设计团队开会，最后定的预算是多少？帮我建一则待办，提醒我下周跟进。」这一轮的流程：

1. Context builder 先用问题检索笔记（← S9 检索与 RAG），拿到最相关的 8 段，每段约 700 token。
2. 第一次调用：模型读完，觉得还需要报价单，于是调用 `notes_search("报价单")`。工具返回 20 笔，每笔约 400 token。
3. 第二次调用：把工具结果放回 context，模型回答并调用 `notes_create` 建待办。

第二次调用的 context 如下。表中的大小和预算都是为了示范取舍而假设的数字，不是实测的笔记助理用量。各部分的输入预算合计 16K（16,000）token；用户这次的输入没有独立分项预算，但仍受整体 context window 限制。这个预算远低于模型的上下文窗口，下一节会说明原因。

| 部分 | 内容 | 预算 | 原始大小 | 实际放入 |
|---|---|---|---|---|
| 工具定义 | `notes_search`、`notes_create`、`web_clip`、`email_draft` | 2,000 | 1,600 | 1,600 |
| 系统提示词 | 角色、回答规则、引用格式 | 1,500 | 1,400 | 1,400 |
| 用户数据 | 名字、时区、今天日期 | 500 | 300 | 300 |
| 对话历史 | 之前的 15 轮 | 4,000 | 9,000 | 2,900 |
| 检索到的笔记 | 8 段 × 700 | 6,000 | 5,600 | 5,600 |
| 工具结果 | `notes_search` 的 20 笔 × 400 | 2,000 | 8,000 | 1,750 |
| 这次的输入 | 用户的问题 | — | 100 | 100 |
| 合计 | | | 26,000 | 13,650 |

两个部分超出预算，各自砍到预算以内（怎么砍见[超出预算时怎么砍？](#-超出预算时怎么砍)）：

- **历史**：最近 4 轮原文保留（4 × 600 = 2,400），较早的 11 轮换成一段 500 token 的摘要，合计 2,900。
- **工具结果**：前 3 笔保留全文（3 × 400 = 1,200），其余 17 笔只留标题（17 × 30 = 510），再加一行约 40 token 的截断说明，合计 1,750。

在这组假设数字下，输入从 26,000 降到 13,650 token，少了约一半。是否仍保留回答所需信息，要用实际问题和 eval 验证。另外用 `max_tokens` 替回答预留约 1,000 token。

只限制总数，工具结果和历史这些容易膨胀的部分，就可能挤掉有用的检索结果。先在 trace 里记录各部分的 token 数，再分别订预算。很多系统第一次量就会发现，工具定义或过长的历史占了一半以上，真正有用的检索结果只占一小块。

<details class="deep">
<summary>准备动手做：怎么量每一部分的 token 数</summary>

- **以 usage 字段为准**：API 回应里的输入 token 数是计费的真实数字，但它只给总数，不分部分。
- **分部分要自己算**：用 provider 的 token counting API 分别量各部分来校准，实时计算时再用近似值（例如依你的数据量出「每个字约几个 token」）。中文的比例因 tokenizer 而异，不要沿用别人的数字。
- **Trace 字段**：每次调用记录各部分的 token 数、被截断的笔数、丢掉的 token 数，以及缓存读写的 token 数（见排序一节）。进阶题 A11 context builder（[代号说明](/zh-cn/guide/how-to-use/#代号怎么读)）要求 100% 的调用都有这些字段。
- **把 builder 写成纯函数**：输入材料、输出 messages，没有副作用，才能用 snapshot 测试（← S6 LLM API 与应用基本功）确认排序和截断没有意外改变。

</details>

### ★ 为什么放越多反而越差？

上下文窗口装得下，不代表模型用得好。输入越长，模型越容易漏看、被干扰、被错误信息带着走，而且通常不会报错。

Chroma 测了 18 个模型，发现输入越长，表现越不稳定，连简单的检索、复制任务也一样。他们把这种现象称为 **context rot**。加入和答案相关、内容却错误的干扰段落，准确率会更差。问题和答案段落的用词越不相近，准确率也掉得越快。

[S9 检索与 RAG](/zh-cn/stages/s09-rag/) 介绍过的 RULER 发现，模型实际能用的长度往往比宣称的短。Lost in the Middle（Liu et al. 2023）则发现，同一段信息放在长 context 的中间，比放在开头或结尾更容易被忽略。

除了长度问题，Drew Breunig 还整理了四种 context 失效模式。以笔记助理为例：

| 类型 | 是什么 | 笔记助理的例子 | 常见修法 |
|---|---|---|---|
| Distraction | 历史太长，模型照着历史里的做法重复，不再自己判断下一步该做什么 | 历史里有 10 次 `notes_search`，模型继续用几乎相同的查询再搜一次 | 摘要较早的历史 |
| Poisoning | 错的内容（模型编出来的答案、回错的工具结果）留在历史里，之后一直被当成事实引用 | 第 3 轮模型误答「预算 50 万」，之后每次回答都沿用这个数字 | 清掉或更正错的内容，不要让它留在历史里 |
| Confusion | 放了和这次任务无关的东西，干扰模型的判断 | 接了 40 个用不到的工具，模型选错工具 | 只放这次可能用到的工具（tool search，← S10 工具与 MCP） |
| Clash | 历史里有前后不一致的说法，模型不知道该信哪一个 | 早期说「时区是台北」，后来说「我搬到东京了」，两句都在历史里 | 以最新的信息覆写，而不是两者并存 |

表中 13,650 token 的版本，很可能比 26,000 token 的版本答得更准，因为删掉的 17 笔报价单全文和 11 轮旧对话，大多是干扰。减少这些内容，也能省钱。

即使模型支持 200K，也不能据此认定放 100K 就没问题。上下文窗口只代表上限。实际能用多长，要像本章必做题一样，在自己的数据上测量，并把信息放在不同位置测试，尤其是容易被忽略的中间位置。

<details class="deep">
<summary>深入一点：Chroma 的实验设计与来源的限制</summary>

- Chroma 的实验把输入长度当成唯一变量，固定任务难度，再观察表现怎么随长度改变。其中几个操弄：加入和答案相似但错误的干扰段落；改变问题和答案段落的语意相似度。必做题的设计（needle、同领域干扰段落、问题用词不同于短文）就是照这个思路缩小版。
- Chroma 是向量数据库厂商，「长 context 不可靠」的结论对它的产品有利；它公开了实验方法，必做题就是照这个方法自己重做一个缩小版。
- 「Context rot」这个名称来自 Chroma；distraction、poisoning、confusion、clash 四类来自 Breunig 的整理。不同文章的分类会重叠，重点是在 trace 里能认出它们。

</details>

### ★ 系统提示词要写多细？

写系统提示词时，先讲清楚原则和必要的格式，从精简的版本开始，遇到失败再补规则。Anthropic 把这种详略程度称为 right altitude。

把每种情况都写成 if-else 分支，prompt 会很脆弱，也难维护。例如：「如果用户问预算，先搜索含『预算』的笔记；如果没找到，改搜『报价』；如果还是没有……」。但只写「你是一个有帮助的笔记助理」又太空泛，模型无从遵循。可以改成：「回答前先看检索到的笔记，答案附上笔记标题与日期。找不到就说找不到，不要猜。创建或修改笔记前，先确认内容。」

要补哪些规则，可以沿用 [S8 Evals 方法论](/zh-cn/stages/s08-evals/) 的错误分析。每添加一条指示，都应该能指出它要处理哪一类已经观察到的失败。

规则多了，彼此容易冲突，也就是上一节提到的 clash，每一条的影响力也会被稀释。60 条规则的系统提示词，通常可以整理成十几条原则，再加几个示范。

**自订 context 格式。** HumanLayer 的 12-factor-agents 整理了 12 条 agent 工程原则，另有附录。其中第 3 条「Own your context window」建议自行掌控 context 的格式。除了标准的 messages 列表，也可以把事件、工具结果和状态序列化，转成自己设计的精简文字格式，放进一则消息。

这样能省 token，也能完全掌控模型看到的内容，但会失去 provider 对标准格式的支持，例如原生的工具调用解析。是否比较好，需要自己用 eval 验证。

<details class="deep">
<summary>准备动手做：自订格式长什么样子</summary>

把笔记助理这一轮的经过写成一则消息，例如：

```xml
<history_summary>用户在整理设计团队的项目；偏好条列式回答。</history_summary>
<event type="search" query="报价单" results="20" shown="3" />
<note title="2026-10-14 设计团队会议" date="2026-10-14">……</note>
<question>最后定的预算是多少？</question>
```

这种写法省掉标准 messages 每则消息的角色标记与 JSON 外壳，也把搜索内容、返回笔数和显示笔数压成一行。用 S8 Evals 方法论的做法，比较两种格式的质量与 token 数，再决定要不要采用。

</details>

### ★ 数据先放还是需要再取？

数据可以在调用前放进 context，也可以只给模型线索和工具，等它需要时再取。实务上常混用，取决于数据多常用到，以及能接受多少延迟。

**预先加载**（pre-load）是在调用前就把可能需要的数据放进 context，S9 检索与 RAG 的做法就是这样。**Just-in-time** 是只给模型轻量的参照（文件名、查询、链接）和工具，让它需要时再去取，Claude Code 用 `grep`（在文件内容里找关键字）、`glob`（依文件名样式找文件）探索代码就是这个做法。前者快、可预测；后者省 context、能处理事先猜不到的需求，但较慢，也需要好的工具与指引。

笔记助理每次预先加载 8 段笔记，输入就多 5,600 token。即使用户只说「帮我建一则待办」，用不到笔记，也得付出这笔成本。全部改成 just-in-time，问预算时又会多一轮调用。模型先调用 `notes_search`，等结果回来再调用一次，增加了来回延迟，第二次还要重送整个 context。

常见做法是，问题明显需要笔记时预先检索，其他情况只给工具。12-factor-agents 附录第 13 条也建议，确定会用到的数据就预先取好，省掉模型自己取数据的一轮调用。

**Progressive disclosure**（渐进揭露）是 just-in-time 的一种设计：先给摘要或索引，模型需要时再展开细节。例如笔记助理先给 200 则笔记的标题清单（每则约 30 token，共 6,000），模型挑中再读全文；全部放全文则是 200 × 1,500 = 300,000 token。工具清单也一样：先只给一行描述，选中了再加载完整 schema（tool search，← S10 工具与 MCP）。[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) 的 skills 就是创建在这个概念上。

每多一轮工具调用，前面的 context 都要重送一次。如果数据几乎每次都会用到，预先加载会比 just-in-time 更省 token，也更快。

### ★ 超出预算时怎么砍？

工具结果和对话历史最容易让 context 膨胀。每种工具结果都要设上限，较旧的内容换成摘要，并告诉模型哪些内容被截断了。

**工具结果。** 一次搜索返回 50 笔完整内容、一次读档返回整个文件，很快就占满 context。常见做法：

- 默认分页与截断：搜索默认只返回前几笔，要更多再翻页。
- 只返回需要的字段：笔记的标题、日期、摘要，而不是整份 metadata。
- 长内容只放摘要与参照：模型需要时再用工具读全文。
- 旧的工具结果在后续调用中清掉，或换成一行「调用过什么、拿到几笔」。这是最轻量的压缩。

**对话历史。** 最近几轮保留原文，较早的换成摘要。在上表的例子里，9,000 token 的历史变成「最近 4 轮原文 + 11 轮的摘要」，共 2,900 token。摘要要留下之后还用得到的事实（用户的决定、偏好、待办），丢掉寒暄和已经完成的步骤。

上表只放前 3 笔工具结果的全文，还要附上一行截断说明，避免模型以为报价单只有 3 份：「共 20 笔，以下显示前 3 笔全文与其余 17 笔的标题；要看某一笔的全文，用 `notes_search` 并指定标题。」

模型只看得到 context 里的内容。没有说明已截断、总共几笔，以及怎么取得更多，它就会把看到的当成全部，给出自信但不完整的答案。

<details class="deep">
<summary>准备动手做：截断规则怎么订</summary>

- **丢弃顺序要写死**：例如先砍工具结果、再压历史、最后才动检索结果；系统提示词和用户这次的输入永远不砍。顺序固定，行为才可预测、可测试。
- **摘要不要每次重写**：摘要放在历史的最前面，如果每一轮都重写，它后面的内容全部无法吃到缓存（见下一节）。常见做法是累积到一定轮数（例如每 10 轮）才把最旧的一批并进摘要。
- **摘要由谁写**：可以用便宜的小模型，但要用 S8 Evals 方法论的做法抽查它有没有漏掉决定或数字；摘要漏掉的事实，对模型来说就不存在了。
- **截断说明也算 token**：预算里要留这一行的空间。

</details>

### ★ 怎么排序才能吃到缓存？

把不变的内容放前面、会变的放后面，重复的前缀就能用缓存，降低成本与延迟。Claude 的缓存需要自己标记才会打开。

模型处理输入时，会把每个 token 的中间结果存成 KV cache（← 模型速成的〈[KV cache](/zh-cn/guide/app-first/#kv-cache以及为什么输出-token-比较贵)〉；深入：[S5 推论与 serving](/zh-cn/stages/s05-inference/)）。Prompt caching 是在服务器端重用相同前缀的 KV cache：只要这次请求的开头和最近某次请求**完全相同**，那一段就不用重新计算。

**价格。** 查证时（2026-11），缓存读取常见是一般输入价格的一成（0.1 倍），部分模型更低。写入缓存可能要加价，例如 Anthropic 5 分钟缓存的写入是 1.25 倍、1 小时缓存是 2 倍。缓存有存活时间，前缀也有最小长度，各家、各模型都不同，以官方文档为准（细节见下方展开）。

假设笔记助理加了更多工具，系统提示词也附上笔记模板，工具定义、系统提示词和共用文档合计形成 20,000 token 的固定前缀，在缓存有效期间用了 50 次：

- 不用缓存：50 × 20,000 = 1,000,000 个输入 token。
- 用缓存：1 次写入（20,000 × 1.25 = 25,000）加 49 次读取（49 × 20,000 × 0.1 = 98,000），约 123,000 个 token 的价格。

前缀部分省了约 88%，延迟也会下降。

缓存只能重用从头开始完全相同的部分，第一个不同的 token 之后都要重算。因此，笔记助理的 context 依变动频率排列：

1. 工具定义（依固定顺序）
2. 系统提示词
3. 用户数据（名字、时区、日期：每个用户、每天不同）
4. 对话历史（只在后面追加）
5. 这次的输入，附上检索到的笔记
6. 工具调用与工具结果（标准 messages 格式会接在模型的工具调用后面）

第 1、2 段由所有用户共用。第 4 段在同一段对话里逐轮变长，前面的内容不变。把用户数据放在系统提示词后面的独立区块，就不会因为用户或日期不同，让前面的共用内容失去缓存。

**Claude 要自己打开缓存。** Claude 的 prompt caching 是 opt-in：要在想缓存的前缀最后一个区块标上 `cache_control`，没标就不会有任何缓存读取。上面的排序里，标在第 2 段（系统提示词）的最后一个区块（另一种标法见下方展开）。OpenAI、Gemini 则会自动缓存够长的前缀，不必设置。不论哪一家，都用回应的 usage 字段（例如 Claude 的 `cache_read_input_tokens`）确认是否命中。

系统提示词开头的时间戳记、顺序不固定的工具列表，以及改写过的历史，都会让后面的缓存失效。例如从多个 MCP server 加载工具时，每次顺序不同，或每轮都重写前面的摘要，就会遇到这个问题。

原本用 OpenAI 的程序换到 Claude 时，需要加上 `cache_control`。没有加，缓存读取就会一直是 0，账单也没有折扣。换 provider 时，要重新确认缓存的启用方式与 usage 字段名称。

<details class="deep">
<summary>准备动手做：各家的缓存细节</summary>

**价格（查证时 2026-11）。** 缓存读取：Anthropic 多数模型是 0.1 倍，最新的几个模型更低（0.05 倍或 0.025 倍）；OpenAI 较新的模型多是 0.1 倍、少数 0.05 倍，较旧的模型则可能是 0.25 到 0.5 倍，要查各模型的价目。写入：Anthropic 5 分钟缓存 1.25 倍、1 小时缓存 2 倍。

**Claude。**

- 缓存前缀依「工具定义 → 系统提示词 → messages」的顺序计算，所以前面的排序正好和它一致。
- 一次请求最多可以标 4 个 `cache_control` 缓存点，例如系统提示词后一个、历史的最后一则一个。
- 请求顶层也可以放 `cache_control`：缓存点会自动放在最后一个区块，随对话往后移，多轮对话用它最简单。但如果最后一个区块每次都不同（例如用户的新问题）、又没有之前的请求写过同样的前缀，这样就不容易命中（必做题第 5 步就是这个情况），所以固定前缀要自己标在它的最后一个区块。
- usage 字段：`cache_creation_input_tokens` 是这次写入缓存的 token 数，`cache_read_input_tokens` 是从缓存读取的 token 数。
- 缓存在存活时间内被读取时会重新计时。

**OpenAI。** 自动缓存，尽力而为；可以设 `prompt_cache_key`，让共用前缀的请求更容易打到同一份缓存。

**本地模型。** llama.cpp、Ollama 也会重用前缀，但没有计费字段，要看 server 返回的计时信息（prefill 时间是否明显变短）。

最小长度、存活时间、价格都会变，动手前先查官方文档。

</details>

<section class="deep-section">

### ○ 压缩 prompt 或改放权重？

LongLLMLingua（Jiang et al. 2023）用小模型删掉 prompt 中较不重要的 token，在长 context 下压缩输入，并维持甚至提升表现；代价是压缩后的文字人类难读，每次压缩结果不同也可能和缓存冲突。另一个问题是：一份知识应该每次放进 context，还是通过微调放进权重（← S4 Post-training 与 reasoning、[S9 检索与 RAG](/zh-cn/stages/s09-rag/) 的决策）？

</section>

## 实践

理解路线（不写程序）：做完「先试一下」就可以跳到自我检查。

### 先试一下（约 10 分钟）

**1.** 笔记助理的总预算是 16K 输入 token。这次的材料：工具定义 1,600、系统提示词 1,400、用户数据 300、对话历史 2,800、检索到的笔记 5,600、工具结果 9,000（30 笔全文）、用户的问题 100，合计 20,800。要砍掉约 5,000 token，先砍哪一块？为什么？

<details class="hint">
<summary>对照答案</summary>

先砍工具结果：它最大，30 笔全文多数是干扰，砍了也能用工具再取。系统提示词和用户的问题不砍；检索结果是回答的依据，最后才动。

</details>

**2.** 一个 10,000 token 的固定前缀，在缓存有效期间被用了 30 次。用写入 1.25 倍、读取 0.1 倍计算，前缀部分的成本比不用缓存省了多少？

<details class="hint">
<summary>对照答案</summary>

不用缓存：30 × 10,000 = 300,000。用缓存：1 次写入 10,000 × 1.25 = 12,500，加 29 次读取 29 × 10,000 × 0.1 = 29,000，共 41,500。省了 (300,000 − 41,500) ÷ 300,000 ≈ 86%。常见错法是把 30 次都算成读取，忘了第一次要写入。

</details>

### 必做：长度、位置与缓存实验

**目标**：测量 context 长度和信息位置对准确率的影响，以及 prompt caching 节省的成本。

**步骤**
1. 准备 20 个 needle：用 LLM 产生 20 段虚构公司的短报告（每段 80–150 字，各有一个独一无二、可以问的事实，例如某个数字或人名），再让它为每段写一个问题，问题的用词不要和短文相同。用虚构内容，是为了确保模型不可能事先知道答案。人工检查 20 题都只有一个正确答案。
2. 准备干扰段落：用同一个 prompt 再产生 250 段虚构公司报告（和 needle 同领域、但不含那 20 个事实，公司名称也不重复），合计约 30K token。也可以加入 S9 检索与 RAG 文档集的切块。
3. 组出 3 种长度（约 2K、8K、32K token）× 3 种位置（开头、中间、结尾）的 context，共 9 种条件，每种跑 20 题。不要设 temperature（Claude 不接受，见 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/#sampling-参数的限制)），用模型的默认值，每种条件跑 3 轮，准确率取 3 轮平均。
4. 记录每种条件的准确率（答案与 needle 的事实相符才算对）、平均输入 token 数、平均延迟与成本。
5. 缓存实验：用一个约 10K token 的固定前缀，在缓存有效期间依次（不要并行）送出 30 个不同的问题，读 usage 字段记录每次的缓存读写。用 Claude 时，把固定前缀放在系统提示词（或独立的第一个区块），在它的最后一个区块标上 `cache_control`，不要用请求顶层的 `cache_control`；原因见[怎么排序才能吃到缓存？](#-怎么排序才能吃到缓存)。OpenAI、Gemini 会自动缓存。
6. 再跑一次，这次在前缀最前面加一行每次请求都不同的时间戳记（精确到毫秒，或改用每次请求的 UUID；只到分钟的时间戳记仍可能命中缓存），比较差异。

**验收**
- 一张 3 × 3 的准确率表，每格附 95% 信赖区间（n = 20 的区间会很宽，这本身就是一个值得记下的观察）。
- 一张「平均输入 token 数 vs 准确率」的图。
- 缓存实验中，第 2–30 次请求至少 28 次有缓存读取。这是依第 5 步加上 `cache_control`、依次送出时 Claude 的情况；OpenAI、Gemini 的自动缓存是尽力而为，用 OpenAI 时可设 `prompt_cache_key`，命中率仍可能略低，写下实际数字即可。
- 缓存实验中，用 usage 字段算出的实际成本，和不用缓存的成本并列。
- 加了时间戳记的版本，缓存读取次数降为 0（或接近 0），并写下原因。

**提示**
- TypeScript：用 S6 LLM API 与应用基本功的调用层即可；token 数一律读 usage 字段；needle 与干扰段落用 structured output（← S7 Prompt、structured output 与 workflows）产生，存成 JSONL。
- Python：同上，用 S6 LLM API 与应用基本功的调用层，以及 structured output（← S7 Prompt、structured output 与 workflows）。
- 用便宜的小模型：540 次调用（9 种条件 × 20 题 × 3 轮）、平均约 14K 输入 token，总计约 750 万 token，便宜模型通常 10 美元以内。模型的上下文窗口要大于 32K（例如 64K 以上），因为 32K 的条件再加上问题与输出会超过 32K。本地模型免费，但 32K context 在笔记本电脑上可能很慢，也可以只做 2K 与 8K。用 Ollama 时先调大 context（见 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/#ollama-的-context-长度)）。
- 本地模型（llama.cpp、Ollama）也有前缀缓存，但量法不同，看 server 返回的计时信息。
- 卡住时：
  - 重读：[为什么放越多反而越差？](#-为什么放越多反而越差)、[怎么排序才能吃到缓存？](#-怎么排序才能吃到缓存)
  - 延伸：Chroma〈Context Rot〉的实验设计段；prompt caching 官方文档的 usage 字段说明

准备 needle 与干扰段落，大约会占一半的工作量。

<section class="deep-section">

### 进阶：系统项目 A11：context builder

**目标**：把系统里零散的 context 组装逻辑集中到一个 context builder，负责预算与排序，让固定前缀能用缓存。预算则依实验结果决定。

**步骤**
1. 写一个 context builder：输入是这次请求可用的所有材料（系统提示词、工具、检索结果、工具结果、历史），输出是要送出的 messages。
2. 为每一部分设 token 预算；超过时依规则截断、摘要或丢弃（例如较旧的工具结果只留一行摘要）。
3. 排序：固定内容在前、变动内容在后；工具定义依固定顺序排列。
4. 在 trace 里记录每一部分的 token 数、被截断的数量、缓存读写 token 数。
5. 用 A8 错误分析与 golden set 的题组，加上 A9 附引用的 RAG 的查询集，在至少 4 种总预算下跑 eval，画出 token 数 vs 质量的曲线。
6. 在自己的文档上做 needle-in-a-haystack：在 10 份文档里各藏一句事实，放在开头、中间、结尾，用你系统的最大预算测试。
7. 用 50 轮的对话重播（record / replay 或脚本），量缓存命中率。用 Claude 时要加上 `cache_control` 才会缓存：多轮对话用请求顶层的 `cache_control` 最简单，缓存点会自动放在最后一个区块、随对话往后移；OpenAI 是自动缓存。

**验收**
- 100% 的调用在 trace 里都有各部分的 token 数。
- 至少 4 个预算点的质量曲线，每点附 95% 信赖区间。
- 据此选定的预算，在 golden set 上不比 A9 附引用的 RAG 差：①跑之前先写下容许的差距 δ（例如 5 个百分点）；②配对差值（新预算 − A9）的 95% 信赖区间下界不低于 −δ；③题数太少、区间太宽而达不到时，增加题数，而不是放宽阈值。
- 50 轮对话重播中，缓存读取的 token 占总输入 token ≥ 60%；达不到的话，指出是哪一部分破坏了前缀。
- Needle 测试：10 句 × 3 个位置的找回率表。
- 选定预算后，平均每次请求的成本和 A9 附引用的 RAG 并列比较。

笔记助理可以把预算分成工具定义、系统提示词与用户数据 4K，检索到的笔记 6K，对话历史 4K，工具结果 2K。用户的名字和时区放在系统提示词后面的动态区块，避免用户或日期不同，让前面的固定内容失去缓存。

**提示**
- TypeScript：token 数可先用 provider 的 token counting API 校准，再用近似值实时计算；context builder 写成纯函数，方便用 snapshot 测试（← S6 LLM API 与应用基本功）。
- Python：同上；builder 的输入输出用 Pydantic 定义，方便记录与重播。
- 成本：4 个预算点 × golden set 加查询集约 100 题，再加 50 轮重播，用中等模型约数美元。用 Ollama 时先调大 context（见 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/#ollama-的-context-长度)）。
- 卡住时：
  - 重读：[Context 怎么分配预算？](#-context-怎么分配预算)、[超出预算时怎么砍？](#-超出预算时怎么砍)、[怎么排序才能吃到缓存？](#-怎么排序才能吃到缓存)
  - 延伸：〈Effective context engineering〉的「The anatomy of effective context」段；prompt caching 文档中前缀顺序与失效条件的段落

</section>

## 自我检查

1. 为什么 context 里放越多数据，不一定越好？请举出两种不同的失效模式，各附一个例子。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：长度本身会让表现不稳、中间的信息容易被忽略；再从 distraction、poisoning、confusion、clash 里挑两种，各配一个具体例子。**常见错法**：只说「会超过上下文窗口」，那是上限问题，不是质量问题。**回读**：[为什么放越多反而越差？](#-为什么放越多反而越差)

   </details>

2. 一个系统的缓存命中率几乎是 0。列出三个你会先检查的原因。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：先查前缀是否每次都变（时间戳记、工具顺序、重写的摘要），再查 Claude 有没有标 `cache_control`。**常见错法**：只看代码，不读 usage 字段确认。**回读**：[怎么排序才能吃到缓存？](#-怎么排序才能吃到缓存)

   </details>

3. 什么情况下应该预先加载，而不是让模型 just-in-time 去取？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：确定或几乎每次都会用到的数据就预先加载，省掉一轮来回和整段 context 的重送。**常见错法**：以为 just-in-time 一定比较省。**回读**：[数据先放还是需要再取？](#-数据先放还是需要再取)

   </details>

4. 你的系统提示词已经写了 60 条规则，模型反而更常犯错。你会怎么重写？依据什么删减？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：从最精简的原则版本重来，每条保留的指示都要对应一个在错误分析中观察到的失败类别；互相冲突的规则合并。**常见错法**：再加一条「请遵守以上所有规则」。**回读**：[系统提示词要写多细？](#-系统提示词要写多细)

   </details>

5. 情境题：一个搜索工具每次返回 30 笔、每笔约 800 token 的完整内容，三轮之后 context 就快满了。请设计一个工具结果预算策略，并说明你会怎么验证它没有伤害质量。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：设返回上限并附截断说明，再用固定题目比较改前改后的质量（附信赖区间）。**常见错法**：砍了却不告诉模型，或只看 token 数变少就宣布成功。**回读**：[超出预算时怎么砍？](#-超出预算时怎么砍)

   </details>

6. 不看讲义，替笔记助理的一次请求列出 context 的各部分、排列顺序，并说明用 Claude 时 `cache_control` 要标在哪里、为什么用户的时区不能放在系统提示词的开头。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：依变动频率由少到多排，`cache_control` 标在系统提示词的最后一个区块。**常见错法**：把时区放在开头，每个用户、每天都让后面的缓存失效。**回读**：[怎么排序才能吃到缓存？](#-怎么排序才能吃到缓存)

   </details>

<section class="deep-section">

## 延伸阅读

想看原始实验、官方细节或其他整理方式，可以读下面的数据。这些都是选读，讲义已经包含本章需要的内容。

### 官方文档与厂商文章

- [Anthropic: Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)（2025-09-29）— attention budget、right altitude、just-in-time 的原始说法，附更多 Claude Code 的实例；后半的长时间任务技巧 S12 Agent loop 与 harness 会再读一次。
- Prompt caching 官方文档：[Anthropic](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)、[OpenAI](https://developers.openai.com/api/docs/guides/prompt-caching) — 各模型的价格、最小长度、存活时间与 usage 字段，以及哪些改动会让缓存失效的完整清单。

### 长 context 研究

- [Chroma: Context Rot](https://www.trychroma.com/research/context-rot)（2025-07-14）— 18 个模型的长度实验，有更多操弄条件与完整的图表。是向量数据库厂商的研究。
- [Liu et al. 2023, Lost in the Middle](https://arxiv.org/abs/2307.03172) — 信息位置影响的原始实验。
- [Jiang et al. 2023, LongLLMLingua](https://arxiv.org/abs/2310.06839) — prompt 压缩的方法与实验。

### 实务整理

- [humanlayer/12-factor-agents](https://github.com/humanlayer/12-factor-agents) — Factor 3「Own your context window」有自订格式的完整示例；附录 Factor 13「Pre-fetch all the context you might need」。部分是 HumanLayer 的产品推广。
- [Drew Breunig: How Long Contexts Fail](https://www.dbreunig.com/2025/06/22/how-contexts-fail-and-how-to-fix-them.html)（2025-06-22）与 [How to Fix Your Context](https://www.dbreunig.com/2025/06/26/how-to-fix-your-context.html)（2025-06-26）— 四种失效模式的原始整理，以及每种修法引用的研究。
- [roadmap.sh AI Agents](https://roadmap.sh/ai-agents) — context 相关节点，拿来检查有没有漏掉的主题。

### 课程

- [Stanford CS 329Z](https://cs329z.stanford.edu/) 第 2、6 讲；[Stanford CS 224G](https://web.stanford.edu/class/cs224g/) 的 context engineering 讲次。

### 中文资源

- [台大 李宏毅 Introduction to GenAI and ML 2025 秋](https://speech.ee.ntu.edu.tw/~hylee/GenAI-ML/2025-fall.php) — 繁中；〈上下文工程〉一讲。
- [iThome 2026〈Day 4 甚么是 Context Engineering〉](https://ithelp.ithome.com.tw/articles/10404121) — 繁中入门；内容未核对。
- [datawhalechina/hello-agents](https://github.com/datawhalechina/hello-agents) — 简中；第 9 章 context engineering。

### 接下来

- 长时间运作的 context 管理：compaction、context reset、结构化笔记、sub-agent 隔离（→ [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)）。
- 记忆：跨对话保留什么、怎么取回（→ [S13 Memory 与个性化](/zh-cn/stages/s13-memory/)）。
- KV 层级的 context 重用（CacheBlend 等），把预先计算好的文档 KV cache 拼接使用（← S5 推论与 serving 的延伸）。

</section>
