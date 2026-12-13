---
# Generated from src/content/docs/stages/s08-evals.md by scripts/zh-cn.mjs. Do not edit.
title: S8 Evals 方法论
head:
  - tag: title
    content: LLM 评估教学：Evals、错误分析与 LLM judge（S8）｜Token2Agent
description: LLM 评估怎么做才可信：从真实 trace 做错误分析、写二元评分标准、用人工标注校准 LLM judge，并为每个指标附上信赖区间，判断系统是不是真的变好了。
sidebar:
  order: 8
  label: S8 Evals 方法论
---

:::note[这一章]
**前置**：[S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)（进阶题需要 A6 流式聊天与 trace、A7 structured output 与 workflow 累积的 trace；[代号怎么读](/zh-cn/guide/how-to-use/#代号怎么读)）；logprobs 的背景见 [模型速成](/zh-cn/guide/app-first/#logits-与-softmax)（深入：[S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)）

**衔接**：→ [S9 检索与 RAG](/zh-cn/stages/s09-rag/)、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)（agent evals）
:::

:::tip[理解路线重点]
- 先一条条读笔记助理的真实记录，把失败分类并计数，再决定要量什么。
- 每种失败用一个过或不过的检查；让模型当评分者前，先和人工判断对照。
- 分数会因题目不同而晃动，两版差距要大过这个晃动才算真的变好。
:::

## 在做什么

LLM 评估（evals）用一组测试题目与明确的评分标准，检查模型或应用的表现。改 prompt、换模型或加检索后，在同一批题目上重跑，才能比较两版的差异。这一章会从真实 trace 归纳失败类型，创建 golden set、设计评分方式，再用人工标注校准 LLM judge，最后用信赖区间判断差异是否可信。

这里先学单次回答的评估。[S9 检索与 RAG](/zh-cn/stages/s09-rag/)会用同一套方法分开检查检索和回答质量；[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)则评估多步骤的执行轨迹。Evals 排在 RAG 和工具之前，因为后面每一章的改动都需要它来判断值不值得。

:::note[按问题找内容]
- 测试题目从哪里来？看 [golden set 的创建方式](#-题目从哪里来)。
- 该用程序、模型还是人评分？看[评分方式与二元标准](#-谁来判对错怎么判)。
- LLM judge 能信吗？看[用人工标注校准模型评分者](#-模型评分者可信吗)。
- 两版分数不同，算进步吗？看[信赖区间与配对比较](#-差几分才算真的变好)。
:::

## 学完能

- 能从「人工 vs judge」对照表算出 TPR、TNR，并手算通过率的 95% 信赖区间。（讲义与自我检查）
- 能说明 pass@k 与 pass^k 的差别，以及某个 benchmark 分数为什么不能代表你的产品。（讲义与自我检查）
- 从真实 trace 做错误分析，归纳出有计数的失败分类。（必做用 60 笔输出；进阶用 100 条真实 trace）
- 为每种失败选择合适的评分方式，并写出二元（pass / fail）的评分标准。（必做）
- 用人工标注校准 LLM judge，回报 TPR 与 TNR。（必做）
- 为每个指标附上 95% 信赖区间（必做），并用配对比较判断两个版本的差异是不是杂讯（进阶）。

## 讲义

先看全貌。一套 eval 是一个循环：

1. **读 trace，找出失败类型**（错误分析）：系统实际上怎么出错、各有几笔。
2. **创建 golden set**：从 trace 挑出一批题目，写下每题的预期行为。
3. **为每种失败选一个评分者**（grader）：程序、模型或人，各自判 pass / fail。
4. **算分数，附上误差范围**：分数是从有限题目估出来的，要知道它会晃多少。
5. **改系统，在同一批题目上重跑**，用配对比较判断是不是真的变好。

整章沿用**笔记助理**的例子。小林问「上次和设计团队开会的结论是什么」，助理读笔记后回答。上一章已让输出稳定、可解析（← [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)），接下来要检查答案质量，以及改动后是否有进步。

### ★ 系统到底怎么出错？

在设计任何指标之前，先一条条读真实的 trace，把失败归纳成有计数的类别。错误分析是 eval 的起点，不是事后补做的事。

让人或模型替答案打有用性 1–5 分，得到平均 3.6 分，仍然不知道该修哪里。错误分析则能指出「40% 的失败是日期算错」，让你针对具体问题写检查、做修正。

**怎么做。** 做法借自质性研究，分两步：

- **Open coding**：逐条读 trace（用户的问题、助理读了哪些笔记、最后的回答），用自己的话写一句「这里哪里不对」。每条只记**第一个**出错的地方，因为后面的错常是前面的错连带造成的；这一步先不分类。
- **Axial coding**：读完一批之后，把这些注记归成几个失败类别，并数每类有几条。

持续读新的 trace，直到不再出现新类别，这个状态叫 **theoretical saturation**（理论饱和）。Hamel Husain 建议从约 100 条开始，并由一位懂领域的人主导判断，避免标准摇摆。

**例子。** 读笔记助理的 100 条 trace，open coding 注记像这样：「说会议在周四，笔记写的是周三」「笔记里没提到预算，助理自己编了一个数字」「用户要添加笔记，助理却当成问题回答」。归纳之后：

| 失败类别 | 笔数 | 能用程序检查吗 |
|---|---|---|
| 答案没有根据笔记、自己编 | 14 | 否，需要 judge 或人 |
| 搞错笔记的日期 | 9 | 部分可以（比对日期字符串） |
| 把添加笔记的请求当成问题回答 | 5 | 可以（检查路由结果） |
| 标签不在词表内 | 3 | 可以 |
| 没有失败 | 69 | — |

这张表直接决定接下来的工作：「自己编」最多，先为它建评分者。

系统或用户改变后，可能出现新的失败类型。每次大改都要再读一批新的 trace，更新错误分析表。

<details class="deep">
<summary>准备动手做：记录格式与节奏</summary>

- **字段**：试算表就够了。每列一条 trace：trace ID、用户输入、输出（或连到 trace 查看页）、open coding 注记、类别（axial coding 之后才填）。
- **先写注记，后定类别**：一开始就套用默认类别（例如「幻觉」「格式错误」），会让你只看见预期中的问题。类别要从注记里长出来，名称要具体到看了就知道怎么修。
- **一人主导**：多人一起标时，每人对「算不算错」的阈值不同。由一位懂领域的人决定标准，其他人提出疑问，比投票有效。
- **饱和怎么判断**：读一批新的 trace，如果每条都能归进既有类别、没有新的类别出现，就可以先停。
- **工具**：Langfuse、Phoenix 都能在 trace 上加注记；自己做一个「一笔一笔看、键盘快速标注」的小页面，常常更快。

</details>

### ★ 题目从哪里来？

Golden set 是一组固定的题目，每题附上预期行为，每次改系统都在同一批题目上重跑。它就是你的产品自己的 benchmark。

**为什么要从 trace 来。** 自己凭空想题目，会偏向你想得到、通常也已经处理好的情况。从错误分析的 trace 挑题，题目的分布才接近真实使用，失败案例也一定涵盖在内。

**怎么建。** 每题记三样东西：输入（用户的问题，加上当时的笔记状态）、预期行为、来源 trace ID。预期行为不一定是一段标准答案，常常是几条可以检查的条件。笔记助理的一题可能是：

- 输入：「上次和设计团队开会的结论是什么？」（笔记库固定在某个版本）
- 预期行为：提到「Q4 改版预算上限 48 万」与「小林负责追踪」；引用的笔记是〈2026-10-14 设计团队会议〉；不出现笔记里没有的数字。
- 来源：trace ID `t-0412`

**成功和失败都要收。** 只收失败案例，你只会知道修好了没，不会知道有没有改坏原本正常的功能。

Golden set 的质量和题数要分开看。50 题有清楚预期行为的题目，比 500 题只有模糊标准答案更有用。题数影响误差范围，下面的统计一节会说明；题目质量则决定是否量到了想量的行为。

### ★ 谁来判对错、怎么判？

评分者（grader）决定每题是 pass 还是 fail。能用程序判断的就用程序，主观但描述得清楚的才交给模型，人用来创建标准和检查模型。

**三种评分者。**

- **程序**：schema 检查、正则表达式（描述字符串样式的写法）、比对执行结果。便宜、快、每次结果一样，能用就先用。例如「标签都在词表的 5 个标签里」（词表见 [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)）、「引用的笔记 ID 真的存在」。
- **模型**：LLM-as-judge，适合「答案有没有根据笔记」「语气是否得体」这类主观但可以描述的标准。
- **人**：最准但最贵，用来创建标准答案和校准模型评分者。

**二元标准优于 Likert 量表。** Likert 量表是从 1（很差）到 5（很好）这种分级评分。评分标准尽量用二元的 pass / fail：二元标准逼你把「好」讲清楚，标注者之间比较一致，结果也直接告诉你要修什么。3 分和 4 分的差别，换一个人常常就判不一样。

**一种失败，一个检查。** 每个失败类别对应一个 **unit assertion**（像单元测试一样，一个检查只验一件事）或一个专门的 judge，而不是一个万用的「整体质量」分数。笔记助理的例子：

| 失败类别 | 评分者 | pass 的条件 |
|---|---|---|
| 标签不在词表内 | 程序 | 每个标签都在词表里 |
| 把添加笔记当成问题 | 程序 | 路由结果等于人工标注的路由 |
| 搞错日期 | 程序 + judge | 答案里的日期都出现在引用的笔记中 |
| 自己编 | judge | 答案的每个事实都能在引用的笔记里找到 |

报告时应并列各类别的 pass / fail 通过率。只加总成一个总分，会再次看不出哪里出了问题。

<details class="deep">
<summary>准备动手做：写一个二元 judge prompt</summary>

- **只判一件事**：prompt 里写清楚这个 judge 只看哪个失败类别，例如「答案中的每个事实是否都能在提供的笔记里找到」。
- **写出 pass 与 fail 的定义和边界例子**：从错误分析的注记里各挑几条真实的 pass、fail 案例放进 prompt，特别是容易判错的边界情况。
- **先写理由，再给结论**：输出 `{reason, pass}`，理由在前，让模型先检查再下结论；理由也方便你在 judge 判错时看出原因。用 structured output（← S7 Prompt、structured output 与 workflows）固定格式。
- **给 judge 足够的数据**：判「有没有根据笔记」时，要把助理当时读到的笔记一起给 judge，不然 judge 只能凭常识猜。

</details>

### ★ 模型评分者可信吗？

模型评分者（LLM-as-judge）方便，但它本身也是一个会出错的系统，要先拿人工标注验证，才能相信它给的分数。

**已知的偏误。** Zheng et al. 2023 整理了三种：**position bias**（比较两个答案时偏好某个位置）、**verbosity bias**（偏好较长的答案）、**self-enhancement bias**（偏好自己产生的答案）。比较两个答案时，要交换顺序各评一次，两次结论一致才算数；不一致就记成平手或交给人。

**把 judge 当成分类器来检查。** 拿一批人工标好 pass / fail 的数据，把 pass 当成要抓的那一类，算两个数字：

- **TPR**（true positive rate）：人工判 pass 的题目中，judge 也判 pass 的比例。
- **TNR**（true negative rate）：人工判 fail 的题目中，judge 也判 fail 的比例。

**例子。** 「自己编」judge 在 30 笔人工标注上的结果：人工判 pass 的 20 笔，judge 判对 18 笔；人工判 fail 的 10 笔，judge 判对 7 笔。

| | judge 判 pass | judge 判 fail |
|---|---|---|
| 人工 pass（20） | 18 | 2 |
| 人工 fail（10） | 3 | 7 |

TPR = 18 ÷ 20 = 0.9，TNR = 7 ÷ 10 = 0.7。整体准确率是 25 ÷ 30 ≈ 83%，看起来不错，但 TNR 0.7 代表每 10 个真的在乱编的答案，judge 会放过 3 个，而抓出乱编正是这个 judge 存在的目的。

**为什么不看整体准确率。** 数据不平衡时它会骗人：如果 90% 的答案都通过，一个永远说「通过」的 judge 也有 90% 准确率，TNR 却是 0。

**dev 与 test 分开。** 调整 judge prompt 时只看一组数据（dev），调完之后在另一组没看过的数据（test）上算 TPR、TNR 再回报。在同一组数据上调到满意再回报，数字会偏高，因为 prompt 已经「背」过这批题目的特例。

评分标准会在看数据的过程中改变，Shankar et al. 2024 称之为 **criteria drift**。例如看过 30 个答案，才发现「引用了正确笔记，但漏掉关键结论」也应算 fail。标准要写下来，随数据修订，再重新标注受影响的题目。

<details class="deep">
<summary>准备动手做：fail 太少，以及 TPR / TNR 的误差</summary>

- **fail 太少**：系统表现不错时，30 笔里可能只有 2–3 笔 fail，TNR 根本算不准。可以用较小的模型或故意弱化的 prompt 再产生一批输出，专门用来凑 fail 样本校准 judge；这些输出不计入系统本身的通过率。
- **TPR / TNR 也要附区间**：它们也是从有限样本估出来的比例。只有 10 笔 fail 时，TNR = 0.8 的 95% 信赖区间大约是 ±25 个百分点（√(0.8 × 0.2 ÷ 10) ≈ 0.126，乘以 1.96），也就是说 TNR 真正落在 0.55 到 1 之间都有可能。区间很宽本身就是结论：需要更多 fail 样本。n 小、p 接近 0 或 1 时，这个公式的区间不准（上例上限超过 1），改用 Wilson 区间（这例约 0.49–0.94）。
- **用 judge 的结果估通过率**：judge 判出来的通过率带着 judge 自己的错误。TPR、TNR 都高时影响小；TNR 低时，judge 报的通过率会比实际高。常用的修正是 Rogan–Gladen 公式：实际通过率 ≈（judge 通过率 + TNR − 1）÷（TPR + TNR − 1），只在 TPR + TNR > 1 时能用。示意：沿用上面的 TPR 0.9、TNR 0.7，假设 judge 判出的通过率是 60%，修正后是 (0.6 + 0.7 − 1) ÷ (0.9 + 0.7 − 1) = 0.3 ÷ 0.6 = 50%。TPR、TNR 本身是从人工标注的样本估出来的，也有误差，所以修正后的区间会比只对 judge 标签做 bootstrap 更宽。

</details>

### ★ 差几分才算真的变好？

Eval 分数是从有限的题目估出来的，换一批题目就会不一样。每个分数都要附上「它大概会晃多少」，比较两个版本时，差异要大过这个晃动才算数。

**分数会晃多少。** 笔记助理在 golden set 的 50 题上答对 40 题，通过率 80%。如果再从同样的使用情境里另外抽 50 题，结果可能是 37 题或 43 题。描述这种晃动的数字叫**标准误**（standard error，SE）；通过率 80%、50 题时约 5.7 个百分点（算式见下方展开）。

**信赖区间。** 把估计值往两边各延伸约 2 个标准误（精确是 1.96 个），就得到 **95% 信赖区间**（confidence interval）：80% ± 11 个百分点，也就是约 69%–91%。意思是：用这种方法算区间，100 次里大约有 95 次会涵盖真正的通过率。报告时写「80%（95% 信赖区间 69%–91%）」，而不是只写「80%」。

**题数和误差的关系。** 标准误随题数的平方根缩小：题数变 4 倍，标准误才减半。50 题时区间约 ±11 个百分点，200 题时约 ±5.5 个百分点。所以想看出几个百分点的差异，通常需要数百题，而不是几十题。

**Bootstrap：不用公式的做法。** 通过率有上面的公式，但其他指标（例如中位数延迟）不一定有简单公式。**Bootstrap** 用电脑模拟「重新抽一批题目」：把手上的 50 题当成全部，从中有放回地重抽 50 题、重算分数，重复上千次，看分数分布的中间 95% 落在哪里。50 题答对 40 题时，bootstrap 得到的区间大约也是 68%–90%，和公式一致；好处是任何指标都能这样算。白话的完整说明见[数学补给〈Bootstrap 信赖区间〉](/zh-cn/guide/math-refresher/#bootstrap-信赖区间)。

**配对比较。** 改了 prompt 之后，新版本答对 43 题（86%），旧版 40 题（80%），差 6 个百分点。如果把两个分数当成互不相关、各自算区间，差值的 95% 信赖区间约是 6 ± 15 个百分点（两个分数各自的晃动叠加起来，算式见下方展开），几乎什么都说不出来。但两个版本跑的是**同一批题目**，可以逐题比较：

| 旧版 | 新版 | 题数 |
|---|---|---|
| 对 | 对 | 38 |
| 错 | 错 | 5 |
| 错 | 对 | 5（新版修好） |
| 对 | 错 | 2（新版改坏） |

两版都对或都错的 43 题，不管题目难易，对差值都没有贡献；真正有信息的只有结果不同的 7 题。逐题看差值算区间（**配对比较**），差值的 95% 信赖区间缩到约 6 ± 10 个百分点，也就是 −4 到 +16（算式见下方展开）。区间包含 0，结论是「无法区分」：新版可能较好，但 50 题还不足以确定。要分出这样的差距，需要更多题目。

**判断规则。** 配对差值的 95% 信赖区间不包含 0 才算显著：整个区间大于 0 是较好，小于 0 是较差，包含 0 就是无法区分。用 bootstrap 算配对差值的区间时，每次重抽的是**题目编号**：同一题在两个版本的结果一起被抽到，再算差值（步骤见下方展开）。

目前的题数无法区分两个版本，还不能认定它们一样好。上例的新版修好 5 题、改坏 2 题，可以增加题目再测，暂时无法判定改动有没有用。

<details class="deep">
<summary>准备动手做：公式、bootstrap 步骤与题目不独立的情况</summary>

公式版（白话复习见[数学补给〈标准误〉](/zh-cn/guide/math-refresher/#平均变异数与标准误)）：

- 通过率 p、题数 n 时，标准误 SE = √(p(1 − p) / n)。50 题、p = 0.8：√(0.8 × 0.2 ÷ 50) = √0.0032 ≈ 0.057。
- 95% 信赖区间 ≈ p ± 1.96 × SE。0.8 ± 1.96 × 0.057 ≈ 0.8 ± 0.11。
- 不配对时，两个版本差值的 SE = √(SE₁² + SE₂²)。上例：√(0.0032 + 0.86 × 0.14 ÷ 50) ≈ √0.0056 ≈ 0.075，乘以 1.96 约 ±15 个百分点。
- 配对时，每题算差值 dᵢ（新版分数 − 旧版分数，只会是 +1、0、−1），差值的 SE = dᵢ 的样本标准差 ÷ √n。上例 5 题 +1、2 题 −1、43 题 0：平均 0.06，样本变异数约 0.139，SE = √(0.139 ÷ 50) ≈ 0.053，乘以 1.96 约 ±10 个百分点。

Bootstrap 的步骤（完整版与伪代码见[数学补给](/zh-cn/guide/math-refresher/#bootstrap-信赖区间)）：

1. 从 n 题中**有放回**地随机抽 n 题（同一题可能被抽到多次），在这批题目上重算指标。
2. 重复 1,000 次以上。
3. 把得到的指标排序，取第 2.5 与第 97.5 百分位当 95% 信赖区间。

- **配对 bootstrap**：每次抽的是「题目编号」，两个版本用同一批抽到的题目算差值，再对差值取百分位。
- **题目不独立**：同一篇笔记出了好几题、或同一段对话拆成好几题时，这些题目的对错会一起动。Miller 2024 建议用 clustered standard errors；用 bootstrap 的话，要以整组题目为单位重抽，不能逐题重抽，否则区间会窄得不真实。
- **题数太少**（例如少于 20 题）时，bootstrap 区间不可靠，直接写「样本太少」。
- **Miller 2024 的两个主要建议**就是本节的两件事：每个分数附上信赖区间；比较版本时用配对比较。
- 样本数要怎么事先规划、一次比较很多版本时要注意什么，见下方 ○ 统计进阶。

</details>

### ★ 要量能力还是可靠度？

题目分两组：量「还做不到的事」的 capability eval，和量「应该一直做得到的事」的 regression eval。同一题跑多次时，要看的是「至少一次成功」还是「每次都成功」，取决于用户怎么用这个功能。

**两种 evals。** **Capability eval** 的通过率低，目的是告诉你往哪里改进，例如「回答需要跨三篇笔记整合的问题」。**Regression eval** 的通过率应该接近 100%，目的是防止改 A 坏 B，例如「标签都在词表内」。capability eval 里的题目稳定通过之后，就「毕业」移到 regression eval。

**同一题跑多次。** LLM 的输出每次可能不同，所以同一题常会跑 k 次：

- **pass@k**：k 次中至少一次成功的概率。来自代码生成的评估（Chen et al. 2021），适合你能自动验证、从多个答案中挑出正确那个的情况，例如生成代码后跑测试。
- **pass^k**：k 次全部成功的概率。来自 τ-bench（Yao et al. 2024），量的是可靠度。用户每次都会遇到的功能应该看这个。

**例子。** 笔记助理的路由单次正确率 90%，各次独立。pass@3 = 1 − 0.1³ = 99.9%，听起来很好；但用户一天用 8 次，8 次全对的概率 pass^8 = 0.9⁸ ≈ 43%，也就是一半以上的日子会遇到至少一次路由错误。

用户通常只看到一个答案，没有人替他从 k 个候选中挑对的。除非系统真的能自动验证并挑选，否则应看 pass^k 或单次成功率，不能只看 pass@k。

Agent 的多步骤任务怎么评估（trajectory eval、模拟用户）留到 [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)。

<details class="deep">
<summary>深入一点：从 n 次样本估 pass@k 与 pass^k</summary>

直接跑 k 次算一次「有没有成功」，估计值的变异很大。实务上每题跑 n 次（n ≥ k），其中 c 次成功，再用组合数估计：

- pass@k ≈ 1 − C(n − c, k) ÷ C(n, k)：从 n 次中随机挑 k 次，全部失败的概率，再用 1 减掉。Chen et al. 2021 提出这个无偏估计。
- pass^k ≈ C(c, k) ÷ C(n, k)：从 n 次中随机挑 k 次，全部成功的概率。τ-bench 用这个方式计算。

例如 n = 10、c = 8、k = 2：pass@2 = 1 − C(2, 2) ÷ C(10, 2) = 1 − 1 ÷ 45 ≈ 0.978；pass^2 = C(8, 2) ÷ C(10, 2) = 28 ÷ 45 ≈ 0.622。最后对所有题目取平均。

</details>

### ★ 公开 benchmark 能信吗？

公开 benchmark 适合缩小候选模型的范围，但它量的不是你的产品；最后的判断要靠自己的 golden set。

**三个常见问题。**

- **Contamination（污染）**：测试题出现在模型的训练数据里，分数高可能只是背过。
- **Saturation（饱和）**：顶尖模型都接近满分，benchmark 再也分不出高下。
- **Construct validity（建构效度）**：benchmark 量到的东西，是不是它宣称要量的能力。Bean et al. 2025 审阅了 445 个 LLM benchmark，发现许多在任务设计与评分方式上都有削弱结论可信度的问题。

**例子。** 某模型在一个通用问答 benchmark 上比现在用的模型高 3 分。对笔记助理来说，这 3 分可能来自 benchmark 里的百科知识题，而笔记助理的工作是根据用户的笔记回答、不准自己补知识。拿两个模型在自己的 golden set 上做配对比较，才知道换了是不是真的更好。

即使公开 benchmark 设计良好，题目分布也和你的用户不同。分数高的模型，在自己的任务上仍需要重新测试。

### ★ 模型知道自己没把握吗？

如果能知道模型对某个答案有多少把握，就可以在没把握时让它说「我不确定」，而不是自信地答错。前提是这个「把握」要和实际正确率对得上。

**信心从哪里来。** 模型输出每个 token 时，都先给出一个概率分布（logits 经过 softmax，← [模型速成](/zh-cn/guide/app-first/#logits-与-softmax)；深入：[S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)）。部分 API 和本地推论引擎可以返回这些概率的对数，叫 **logprobs**。答案 token 的概率可以当作「信心」：logprob −0.1 换回概率约 0.90，−2.3 约 0.10（概率＝e 的 logprob 次方）。

**Abstention（弃答）。** 信心低于某个阈值时，不给答案，改说「我不确定」或转给人。笔记助理被问到笔记里没有的事时，弃答比编一个答案好得多。

**Calibration（校准）。** 只有模型 **calibrated** 时，信心才能拿来决定要不要弃答：信心 80% 的答案，大约 80% 是对的。检查方法是画 **reliability diagram**：把答案依信心分组（例如 0.6–0.7、0.7–0.8……），每组算实际准确率，画成图和对角线比较。如果信心 0.9 那组实际只对了 60%，模型就是过度自信，阈值要另外调。Kadavath et al. 2022 发现大型模型在部分设置下相当 calibrated，但后训练、题型和提问方式都会影响。

**拿不到 logprobs 时。** 不是每家 API、每个模型都提供 logprobs（推理模型通常没有）。替代做法是同一题抽样多次，看答案是否一致（self-consistency）：5 次有 5 次答案相同，比 5 次各说各话可信；或让模型自己说出信心，但这通常较不可靠。不管用哪种，都要用 reliability diagram 检查。

模型文字里的信心，常与实际正确率对不上。即使它说「我很确定」，也要用有标准答案的数据测量。[S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/) 会再说明怎么向用户呈现不确定性。

### ★ 一个任务花多少钱？

成本要以「完成一个任务」为单位计算，而且和质量一起报；否则质量的提升可能是用好几倍的成本换来的。

**为什么以任务为单位。** 用户问一个问题，系统可能调用模型好几次：先分类路由、再回答，失败时重试。只看「每次调用多少钱」会低估真正的成本。

**例子（价格为示意）。** 笔记助理回答一个问题：路由调用 0.1 美分、回答调用 0.8 美分，10% 的请求要重试回答一次。每任务成本 = 0.1 + 0.8 × 1.1 = 0.98 美分。如果新版 prompt 让通过率提升 2 个百分点，但 prompt 加长让回答调用的成本变成三倍（2.4 美分），每任务成本会变成约 2.7 美分（0.1 + 2.4 × 1.1 = 2.74），这个取舍要明白写出来。Kapoor et al. 2024 对 agent 评估提出同样的批评：只报准确率、不报成本，比较就不公平。

**预算与警示。** 替整个 eval run 和日常使用各设一个预算，超过时发出警示。Judge 的调用也是成本，一次 eval run 要算进去。从 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) 开始记录的每次调用成本，就是这里的原始数据。

便宜的模型不一定让每任务成本变低。如果它的失败率高、需要更多重试或人工处理，算到任务层级反而可能更贵。

<section class="deep-section">

### ○ 统计进阶：样本数规划、多重比较、标注者一致性、校准指标

给熟统计、想算得更精确的读者。这些都不是必做题的要求。

**样本数规划（检定力）**：先决定想检测多大的差异 d，再算要几题。配对比较时，以 5% 显著水准、80% 检定力（真的有差异 d 时，有 80% 的概率检测到）为例，题数约为 (1.96 + 0.84)² × 配对差值的变异数 ÷ d²。配对差值的变异数不知道时，先用 30–50 题的小样本估一个，再算需要的题数。

**多重比较**：一次比较 4 个 prompt 变体、每个都用 95% 信赖区间判断时，至少一个「看起来显著」的概率会比 5% 高很多。可以用 Bonferroni 校正（显著水准除以比较次数，例如 4 次比较就用 98.75% 信赖区间），或事先只指定一组要正式比较的版本，其他当探索。

**标注者一致性（Cohen's κ）**：两位标注者的一致率，扣掉「随便猜也会一致」的部分之后还剩多少，就是 Cohen's κ；1 是完全一致，0 是和随机猜一样。有多位标注者时，先用 κ 检查人和人之间是否一致；人和人都对不齐时，评分标准本身需要改写，这时拿人工标注算 judge 的 TPR / TNR 没有意义。

**校准指标（ECE、Brier score）**：要用一个数字总结 calibration 时，**ECE**（expected calibration error）把答案依信心分组，算每组「平均信心 − 实际准确率」的绝对值，再依组内笔数加权平均；**Brier score** 是每笔（信心 − 实际对错 0 或 1）² 的平均，越小越好。ECE 依分组方式而变，报告时写明分几组。

</section>

<section class="deep-section">

### ○ 繁中评测和合成题能用吗？

想知道模型在台湾语境、繁体中文上的表现，可以参考 TMLU、TMMLU+、TCEval 等评测（见 [MiuLab/Taiwan-LLM](https://github.com/MiuLab/Taiwan-LLM)）。用 LLM 产生评测题目可以快速扩充数量，但题目常偏简单、风格单一，而且用同一家模型出题又答题会高估分数；合成题应该补充、而不是取代从真实 trace 来的题目。

</section>

## 实践

理解路线（不写程序）：做完「先试一下」就可以跳到自我检查。

### 先试一下（约 10 分钟）

小林问「设计团队下次什么时候开会？」，引用的笔记写「下次 10/28 再开」，助理回答：「下次会议是 10/21，届时会确认 Q4 预算。」写出这条 trace 的 open coding 注记，再为这种失败写一条二元的 pass 条件，并说明该用哪种评分者。

<details class="hint">
<summary>对照答案</summary>

注记只记第一个错：「下次开会日期说成 10/21，笔记写 10/28」。「届时会确认预算」笔记里也没有，先不记；它若反复出现，之后可另成一类。pass 条件例如「答案里的每个日期都出现在引用的笔记中，而且指的是同一件事」；比对日期字符串可以用程序，判断「是不是同一件事」要加 judge。

</details>

### 必做：从输出到校准过的 judge

必做题沿用 [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) 的合成短文，而不是笔记助理：数据有标准答案、别人也能重跑，练的方法完全相同。

**目标**：为一个小型 LLM 功能做完一轮错误分析，并创建一个经人工校准的 judge。

**步骤与验收**（分四个阶段，做完任一阶段都能停下来检查成果）

**阶段 1：错误分类**（步骤 1–3）

1. 选一个 LLM 功能并准备 60 笔输入，二选一：
   - **默认**：[S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) 必做题的 `summary` 字段。取那 100 段短文的前 60 段，功能是「用一句话摘要这段文字」。
   - **英文替代**：Hugging Face 数据集 [`abisee/cnn_dailymail`](https://huggingface.co/datasets/abisee/cnn_dailymail)（版本 3.0.0）test split 的前 60 篇新闻，功能是「把新闻摘要成一句话」。

   产生 60 笔输出并存下来，连同产生它们的程序与 prompt 一起 commit。
2. Open coding：逐笔阅读，每笔写一句「哪里不对」（没问题就写 OK）。
3. Axial coding：把注记归成失败类别（通常 3–6 个；数据里实际有几类就几类，不要硬凑），数每类几笔。

验收：60 笔都有 open coding 注记；失败类别从注记归纳而来，每类有计数。

**阶段 2：写 grader**（步骤 4）

4. 选一个无法用程序检查的类别，写一个二元 judge prompt：输出理由与 pass / fail。

成果：一份 judge prompt，可以先拿几笔输出试跑（这个阶段没有数字验收）。

**阶段 3：校准 judge**（步骤 5–6）

5. 自己为 60 笔标注这个类别的 pass / fail（把 pass 当成要抓的那一类）。分成 dev 30 笔、test 30 笔，确保 test 里至少有 10 笔 fail。fail 不够的话，用较小的模型或故意弱化的 prompt（例如拿掉长度限制）再产生一批输出，标注后依比例分到 dev 与 test，并记下补了几笔；之后的 dev / test 笔数以实际笔数为准。
6. 只用 dev 调整 judge prompt。调整完先 commit judge prompt，再在 test 上跑一次，算 TPR（人工 pass 中 judge 也判 pass 的比例）与 TNR（人工 fail 中 judge 也判 fail 的比例），并把 test 结果档也 commit。

验收：
- Judge 在 test 上（至少 30 笔、其中至少 10 笔 fail，以实际笔数为准）TPR ≥ 0.8 且 TNR ≥ 0.8，并附上两者的 95% 信赖区间（只有 10 笔左右的 fail 时，TNR 的区间会很宽，这也是结论的一部分）；没达到 0.8 的话，写出你认为的原因与下一步。
- 证明 test 结果出来之后 judge prompt 没有再修改：judge prompt 最后一次修改的 commit 是 test 结果 commit 的祖先，而且之后没有再改 judge prompt（用 `git log -- <judge prompt 档>` 可以验证）。

**阶段 4：统计比较**（步骤 7）

7. 用 judge 在原本的 60 笔输出上算通过率，再用 bootstrap 算 95% 信赖区间。第 5 步补进来的弱化输出只是为了凑到足够的 fail 来校准 judge，不计入通过率。

验收：原本 60 笔的通过率附 95% bootstrap 信赖区间（例如「72%，95% 信赖区间 60%–83%」）。

**提示**
- TypeScript：用 structured output（← S7 Prompt、structured output 与 workflows）让 judge 输出 `{reason, pass}`；bootstrap 自己写 20 行即可。
- Python：pandas 整理标注；[`scipy.stats.bootstrap`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.bootstrap.html) 算区间。
- 标注工具：试算表就够了。想快一点，可以做一个按 `p` / `f` 逐笔标注的小网页、Streamlit 页面、Jupyter `ipywidgets` 按钮或终端脚本，通常 30–60 分钟。
- 第 7 步的 judge TNR 偏低时，可以再用讲义〈[模型评分者可信吗？](#-模型评分者可信吗)〉展开段的 Rogan–Gladen 公式修正通过率，和未修正的数字并列（不影响验收）。
- 成本：60 笔产生加上 judge 迭代约数百次调用，用便宜的模型通常不到 2 美元。
- 卡住时：
  - 重读：[系统到底怎么出错？](#-系统到底怎么出错)、[模型评分者可信吗？](#-模型评分者可信吗)（含「fail 太少」）、[差几分才算真的变好？](#-差几分才算真的变好)
  - 延伸：[数学补给〈Bootstrap 信赖区间〉](/zh-cn/guide/math-refresher/#bootstrap-信赖区间)；Hamel〈Using LLM-as-a-Judge〉

**提醒**：主要的工作量在两轮人工阅读与标注。

:::note[实测（2026-12-10）]
**环境**：Apple M1 Max、64 GB 内存，Ollama 0.40.21，关闭 thinking，费用 0。依 S7 必做第 1 步用固定种子产生标准答案，再由 `qwen3:8b` 写 60 段客服短文；程序检查日期与金额，不符就重写，最后 59 段完全符合，1 段日期换了写法但值正确。受测功能是 `qwen3:8b` 的「用一句话摘要这段文字」，judge 也用 `qwen3:8b`（temperature 0、structured output），受测模型和 judge 是同一个。程序由 Claude Code 依本题规格撰写并执行；open coding 与 pass / fail 标注也由 Claude 完成，并在 judge 第一次执行前 commit；另一个看不到这份标注的 Claude 子代理独立重标 120 笔，118 笔一致（Cohen's κ 0.94）。

**阶段 1**：60 笔的失败类别：照抄原文人称（「感谢您」「我们」）30 笔、事实错误 4 笔、几乎逐字照抄 2 笔、大陆用语 1 笔，没问题 23 笔。

**阶段 3**：judge 检查「内容正确」，也就是没有写错或无中生有，也没有漏掉主要事件。原本 60 笔只有 4 笔 fail，所以补了 60 笔 `qwen3:0.6b` 的输出（18 笔 fail），dev、test 各 60 笔，各有 11 笔 fail。judge prompt 在 dev 上改了 5 版，定稿后才在 test 上跑，成绩取第一次：

| | judge 判对 | 比例 | Wilson 95% 信赖区间 |
|---|---|---|---|
| TPR（标注 pass 49 笔） | 46 | 0.94 | [0.83, 0.98] |
| TNR（标注 fail 11 笔） | 10 | 0.91 | [0.62, 0.98] |

之后同一版 prompt 在 test 上再跑两次，只为了确认结果稳定，60 笔的判断都和第一次相同。

这组数字有两个限制。第一，标注时注记为「边界」的 6 笔随机切分后全部落在 dev，test 里都是比较明确的案例。第二，独立重标和原标注不一致的 2 笔都在 test，其中一笔把「即将安排发货」写成「已安排发货」，照同一套标准应该算 fail；改判之后 TPR 0.96（46/48）、TNR 0.83（10/12，Wilson 区间 [0.55, 0.95]）。

**阶段 4**：judge 在原本 60 笔上的通过率是 93%（56/60），bootstrap 95% 信赖区间 87%–98%。p 接近 1 时 bootstrap 区间容易偏窄，同一比例的 Wilson 区间是 84%–97%。

**过程中的问题**：
- 第一次补 fail 用的是拿掉长度限制的弱化 prompt（只写「摘要这段文字」），结果 `qwen3:0.6b` 几乎整段照抄原文，60 笔里只有 2 笔加了原文没有的内容，fail 还是不够。改成小模型加原本的「一句话」限制，它才开始漏掉主要事件，例如整句摘要只剩「8980元」或「感谢您的来信。」。
- 判断标准也跟着改了：本来只看事实错误，看过小模型这批之后，加上「漏掉主要事件」。
- 第 2 版 judge prompt 的示例取自标注时看到的错误，没有先排除 test。第 3 版拿掉了两个明显取自 test 的例子，但「核心问题」那条的例子（「账单金额不对」「气氛平和」）一直留到最终版，和 test 里 3 笔 fail 很像。这 3 笔 judge 都判对了；不算它们，TNR 是 7/8。这是本次结果最大的瑕疵：写 judge prompt 时应该只打开 dev。
- 前 3 版只在 prompt 里列出错误类型，dev 的 TNR 停在 0.73。第 4 版要求 judge 先填「原文说话者」「摘要说话者」「核心事件」「摘要有没有写到核心事件」几个字段再判断，dev 的 TNR 升到 0.91，但开始把省略细节判成 fail（TPR 0.94）。第 5 版写明省略不算错误，dev 的 TPR 回到 1.00、TNR 是 0.82，用这一版跑 test。
- judge 自己也会读错：test 里有一笔，它把摘要写的「25574元」看成「25570元」，因此判 fail。

**对照讲义**：[模型评分者可信吗？](#-模型评分者可信吗)提到的几件事都遇到了：系统表现好时 fail 太少（60 笔只有 4 笔），要另外补；只有 11 笔 fail 时，TNR 的区间从 0.62 到 0.98；评分标准在看数据的过程中改变（criteria drift）。

**讲义没提到的：补来的 fail 校准不了真正的 fail**：原本 60 笔的标注通过率也是 93%，但这是巧合：judge 误杀 2 笔、漏掉 2 笔，刚好抵销。原本的 4 笔 fail 都很细微（1/11 写成 11 月 1 日、条件句写成必要步骤、说话者换错、谁要求谁说反），judge 只抓到 2 笔；小模型补来的 fail 大多整句漏掉主要事件，只剩客套话、金额或气氛描述，test 里 9 笔全被抓到。原因这次分不开：可能是真正的错误本来就难抓，也可能是讲义提到的 self-enhancement bias，因为原本 60 笔和 judge 是同一个模型。不管是哪个，拿 test 的 TPR、TNR 做 Rogan–Gladen 修正都会失准：得到 99%，反而离标注更远。这个修正值的区间这次也算不准，因为 test 和原本 60 笔有 30 笔重叠，修正后超过 100% 的值又被截断，所以不列出。修正公式假设 judge 在两批数据上的错误率相同，补来的 fail 和真正的 fail 不像时，这个假设就不成立。
:::

<section class="deep-section">

### 进阶：系统项目 A8：错误分析、golden set 与 eval runner

**目标**：用你系统的真实 trace 创建第一套可重跑的 eval。

**步骤**
1. 从系统项目前两步（A6 流式聊天与 trace、A7 structured output 与 workflow）的系统导出至少 100 条真实 trace（不够的话继续用到够，或请你的用户帮忙用）。
2. 做 open / axial coding 直到饱和，产出一张失败分类表：类别、定义、计数、示例 trace ID。
3. 从 trace 创建 golden set ≥ 50 题：包含失败和成功的案例，每题记录来源 trace ID 与预期行为。
4. 对至少 2 种失败写程序 assertion；对至少 1 种主观失败创建 LLM judge，用 ≥ 20 笔未参与调整的人工标注校准。
5. 写一个 eval runner：一个指令跑完 golden set，输出每个指标的通过率、95% 信赖区间、这次 eval 的总成本，以及系统的平均每任务成本。
6. 把题目标成 capability 或 regression 两组。
7. 用 runner 比较两个 prompt 版本（或两个模型），用配对比较判断差异是否显著。

**验收**
- 失败分类表至少涵盖 100 条 trace，类别有计数。
- Golden set ≥ 50 题，100% 都有来源 trace ID。
- Judge 在保留的标注数据上 TPR、TNR 都 ≥ 0.8。
- 每个指标都附 95% 信赖区间；报告中有 eval 总成本与每任务成本。
- 一份配对比较报告，结论明确写出「显著较好 / 较差 / 无法区分」：配对差值的 95% 信赖区间不包含 0 才算显著（整个区间大于 0 是较好、小于 0 是较差），包含 0 就是无法区分。

以笔记助理为例：常见的失败类别可能是「答案没有根据笔记、自己编」「搞错笔记的日期」「标签不在词表内」「把添加笔记的请求当成问题回答」；前两类需要 judge 或人工，后两类可以写程序检查。

**提示**
- TypeScript：eval runner 可以是一个 Vitest 以外的独立 script，避免和单元测试混在一起；结果存成 JSONL 方便比较。
- Python：pytest 或纯 script 皆可；[promptfoo](https://www.promptfoo.dev/docs/intro/) 也能当 runner，但先自己写一次，才知道它帮你做了什么。
- 数据查看：Langfuse、Phoenix 都能标注 trace；或自己做一个简单的查看页，Hamel 的 Field Guide 很推荐这样做。不写网页的话，Jupyter notebook 或 Streamlit 也能做出同样的「一笔一笔看、快速标注」流程。
- 成本：一次 eval run 通常是几十到几百次调用；记下来，到 [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) 时会反复跑。
- 卡住时：
  - 重读：[系统到底怎么出错？](#-系统到底怎么出错)、[题目从哪里来？](#-题目从哪里来)、[差几分才算真的变好？](#-差几分才算真的变好)
  - 延伸：Hamel〈A Field Guide to Rapidly Improving AI Products〉；Miller 2024 的配对比较段落

</section>

## 自我检查

1. 为什么错误分析要在设计指标之前？如果直接用「有用性 1–5 分」会漏掉什么？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：平均分数不告诉你哪里坏、该修什么；错误分析给出有计数、可以检查和修的失败类别，指标从这些类别来。**常见错法**：先定指标再找数据，只量到预期中的问题。**回读**：[系统到底怎么出错？](#-系统到底怎么出错)

   </details>

2. 一个 judge 的准确率是 92%，你可以直接相信它吗？还需要看什么？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：fail 少时，准确率高也可能 TNR 很低；要看 test 上的 TPR 与 TNR，而且 test 没参与调整 prompt。**常见错法**：数据不平衡时只看整体准确率。**回读**：[模型评分者可信吗？](#-模型评分者可信吗)

   </details>

3. 版本 A 通过率 78%、版本 B 82%，各 50 题。你能说 B 比较好吗？要怎么判断？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：50 题的区间约 ±11 个百分点，4 点差距不够；要在同一批题目上做配对比较，看差值的 95% 信赖区间是否包含 0。**常见错法**：把「无法区分」说成「一样好」。**回读**：[差几分才算真的变好？](#-差几分才算真的变好)

   </details>

4. 一个功能单次成功率 95%，用户每天用 10 次。用 pass^k 的观点，这对用户体验代表什么？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：pass^10 = 0.95¹⁰ ≈ 0.60，约 40% 的日子会遇到至少一次失败。**常见错法**：看到单次 95% 就以为体验够好。**回读**：[要量能力还是可靠度？](#-要量能力还是可靠度)

   </details>

5. 情境题：主管看到某模型在一个公开 benchmark 上赢了 3 分，要求立刻换模型。你会怎么回应，并提出什么验证步骤？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：benchmark 可能有污染、饱和或效度问题，题目分布也不是你的用户；在自己的 golden set 上做配对比较，并一起看每任务成本。**常见错法**：把 benchmark 分数当成自己产品的表现。**回读**：[公开 benchmark 能信吗？](#-公开-benchmark-能信吗)

   </details>

6. 一个 judge 在 test 上的结果：人工 pass 的 25 笔中判 pass 22 笔，人工 fail 的 10 笔中判 fail 6 笔。算出 TPR、TNR 与整体准确率，这个 judge 可以用吗？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：TPR = 22 ÷ 25 = 0.88，TNR = 6 ÷ 10 = 0.6，整体 28 ÷ 35 = 80%；TNR 0.6 代表每 10 个 fail 放过 4 个，还不能用。**常见错法**：看整体 80% 就说可以用。**回读**：[模型评分者可信吗？](#-模型评分者可信吗)

   </details>

7. 笔记助理 50 题答对 40 题，95% 信赖区间约 ±11 个百分点。题数加到 200 题、通过率不变，区间大约变成多少？为什么不是 ±2.75？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：标准误随题数的平方根缩小，题数 4 倍、区间减半，约 ±5.5 个百分点。**常见错法**：以为区间和题数成反比。**回读**：[差几分才算真的变好？](#-差几分才算真的变好)

   </details>


:::tip[走应用路线的读者]
不读 Part I 模型原理也能继续往下走。想深入的话，现在是选读 [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/) 与 [S5 推论与 serving](/zh-cn/stages/s05-inference/) 的好时机，这两章和应用最相关（见[应用路线](/zh-cn/guide/app-first/#什么时候值得读-part-i)）。
:::

<section class="deep-section">

## 延伸阅读

讲义已经涵盖这一章需要的内容。下面的数据适合想看更多实务细节、原始论文或跟着课程练习的人，都不是必读。

### 实务指南

- [Hamel Husain: Your AI Product Needs Evals](https://hamel.dev/blog/posts/evals/)（2024-03-29）— 为什么要做 eval，以及三个层级的评估，有完整的真实案例。
- [Hamel Husain: AI Evals: Everything You Need to Know](https://hamel.dev/blog/posts/evals-faq/)（2026-09）— 错误分析、binary vs Likert、judge 校准的问答集；持续更新，是这一章最值得追踪的来源。
- [Hamel Husain: A Field Guide to Rapidly Improving AI Products](https://hamel.dev/blog/posts/field-guide/)（2025-03-24）— 错误分析与数据查看工具的实务，做 A8 错误分析与 golden set 时很有用。
- [Hamel Husain: Using LLM-as-a-Judge For Evaluation: A Complete Guide](https://hamel.dev/blog/posts/llm-judge/)（2024-10-29）— 一步步创建并校准 judge，对应必做题。
- [Anthropic: Demystifying evals for AI agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)（2026-01-09）— 先读词汇与 grader 分类的部分，agent 部分留到 S14 Agent evals、数据与优化。
- Chip Huyen《AI Engineering》（付费书）第 3–4 章 — 评估方法与评估流程的系统性整理。

### 原始论文

- [Miller 2024, Adding Error Bars to Evals](https://arxiv.org/abs/2411.00640) — 信赖区间、配对比较、clustered standard errors 与样本数的完整推导。
- [Zheng et al. 2023, Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena](https://arxiv.org/abs/2306.05685) — judge 三种偏误的原始实验。
- [Shankar et al. 2024, Who Validates the Validators?](https://arxiv.org/abs/2404.12272) — criteria drift 与 judge 对齐的用户研究。
- [Chen et al. 2021, Evaluating Large Language Models Trained on Code](https://arxiv.org/abs/2107.03374) — pass@k 的定义与无偏估计。
- [Yao et al. 2024, τ-bench](https://arxiv.org/abs/2406.12045) — pass^k 的出处。
- [Bean et al. 2025, Measuring what Matters: Construct Validity in LLM Benchmarks](https://arxiv.org/abs/2511.04703) — 445 个 benchmark 效度的系统性审阅。
- [Kadavath et al. 2022, Language Models (Mostly) Know What They Know](https://arxiv.org/abs/2207.05221) — 大型模型 calibration 的实验。
- [Kapoor et al. 2024, AI Agents That Matter](https://arxiv.org/abs/2407.01502) — 质量与成本要一起报的论证。

### 课程与工具

- [Stanford CS 329Z](https://cs329z.stanford.edu/) 第 13、15 讲（2026 秋季；11/4 agent 评估与 11/11 LLM-as-judge，幻灯片已公开）；[Stanford CS224N](https://web.stanford.edu/class/cs224n/) 的第 4 份作业（LLM 评估）。
- [anthropics/courses](https://github.com/anthropics/courses) — prompt evaluations 课程，有可执行的示例。已封存。
- [Ragas](https://docs.ragas.io/) 等 RAG 评估框架 — S9 检索与 RAG 会用到；先理解它的指标怎么算，再拿来用。

### 中文资源

- [datawhalechina/diy-llm](https://github.com/datawhalechina/diy-llm) — 简中；第 12 章评估与作业 6。
- [datawhalechina/tiny-universe](https://github.com/datawhalechina/tiny-universe) — 简中；TinyEval 是最小的评估框架实践。
- [台大 李宏毅 生成式 AI 导论 2024](https://speech.ee.ntu.edu.tw/~hylee/genai/2024-spring.php) — 繁中；第 12 讲〈浅谈检定大型语言模型能力的各种方式〉。
- [MiuLab/Taiwan-LLM](https://github.com/MiuLab/Taiwan-LLM) — 繁中评测集（TMLU 等）的入口。是模型 repo，不是教材。

</section>
