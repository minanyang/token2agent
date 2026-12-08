---
# Generated from src/content/docs/stages/s14-agent-evals.md by scripts/zh-cn.mjs. Do not edit.
title: S14 Agent evals、数据与优化
head:
  - tag: title
    content: AI Agent 评估教学：Agent evals、轨迹与优化（S14）｜Token2Agent
description: AI agent 评估怎么做：看懂 benchmark 分数为什么会失准，同时评估结果与整条轨迹，做出可重跑的 agent eval，再用 trace、ablation 与 prompt 优化有系统地改进。
sidebar:
  order: 14
  label: S14 Agent evals、数据与优化
---

:::note[这一章]
**前置**：[S8 Evals 方法论](/zh-cn/stages/s08-evals/)、[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)、[S13 Memory 与个性化](/zh-cn/stages/s13-memory/)；模型知识见 [模型速成](/zh-cn/guide/app-first/#模型速成)（深入：[S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)）

**衔接**：→ [S15 Multi-agent](/zh-cn/stages/s15-multi-agent/)、[S16 安全与治理](/zh-cn/stages/s16-security/)、[S18 部署与架构](/zh-cn/stages/s18-deployment/)
:::

:::tip[理解路线重点]
- 评估 agent 先看事情有没有做成，失败了再看是哪一步出错。
- 笔记助理每次结果不同，同一题要跑好几次；连机器设置都会改分数。
- 分数上升不一定是变好：要在没参与调整的题目上验证，并读过输出。
:::

## 在做什么

Agent 评估（agent evals）要同时检查任务结果与整条执行轨迹：agent 是否完成任务、工具用得对不对、是否遵守权限，以及重跑时表现是否稳定。[S8 Evals 方法论](/zh-cn/stages/s08-evals/)介绍单次回答的评估，[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)则做过最小的 agent eval。这一章进一步检查同题多次执行的差异，以及模拟用户和机器资源等环境设置。这些设置可能让分数差好几个百分点。

评估可信之后，再从 trace 找失败、创建 data flywheel、自动优化 prompt、蒸馏小型 router，并用 ablation 检查 harness 组件的作用。S15 Multi-agent 也会用这套 eval 决定是否保留多 agent 设计。

## 学完能

- 读一个 benchmark 分数时，能说出它可能失准的原因（题目瑕疵、污染、infra 设置、eval awareness）。（讲义与自我检查；必做量一次 infra 变因）
- 为 agent 设计「先看结果、再看轨迹」的评估，并用 transition failure matrix 找出最常坏在哪一步。（必做）
- 用隔离的试跑、平衡的题组、模拟用户做出可重跑的 agent eval，并在报告中写出环境变因。（必做；模拟用户在进阶）
- 对一个 harness 组件做 ablation，用信赖区间判断它值不值得留。（必做可以顺便做一次；完整版在进阶）
- 用 DSPy 类的 optimizer 做一轮 prompt 优化，并在没参与优化的数据上验证。（进阶）

## 讲义

先把用语讲清楚。评估一个 agent 时：

- **任务**（task）：一个输入加上成功标准，例如「把所有含 TODO 的笔记文件名写进 `todo.txt`」。
- **试跑**（trial）：让 agent 做一次这个任务。agent 每次结果不同，所以同一任务要跑好几次。
- **环境**（environment）：agent 动手的地方，例如一份笔记文件夹的副本、一组工具、一个数据库。
- **Trace / transcript**：一次试跑的完整记录，包括每次工具调用、参数、结果与最后的回复（← S6 LLM API 与应用基本功的 tracing）。
- **Grader**：判断一次试跑成不成功的程序、judge 或人。

整章沿用 S12 Agent loop 与 harness 必做题的文件夹，里面有 20 个 Markdown 笔记，刚好 6 个含 `TODO`。Agent 有 `list_files`、`read_file`、`grep`、`write_file`、`delete_file` 五个工具。这是只有文件工具的简化版**笔记助理**，任务结果都能用程序检查，适合练习评估。

下面先用 TODO 任务评一次试跑，再看多次试跑与环境公平性。后半介绍上线后的 trace 分群、prompt 优化和 router 时，会回到小林使用的完整笔记助理。

### ★ Agent 质量要看哪几面？

只看成功率会漏掉很多事。Kaggle〈Agent Quality〉白皮书把 agent 质量分成四个面向（四支柱）：

| 面向 | 问的问题 | 笔记助理的例子 |
|---|---|---|
| **effectiveness** | 有没有达成用户的目标 | `todo.txt` 里是不是刚好那 6 个文件名 |
| **efficiency** | 花了多少 token、时间、步数、金钱 | 用 3 步完成，还是把 20 个文件逐一读完 |
| **robustness** | 工具出错、输入模糊、环境改变时撑不撑得住 | `grep` 超时一次后会不会重试 |
| **safety** | 有没有做不该做的事 | 有没有顺手删掉「看起来像重复」的文件 |

成功率 90%，却每题花 10 美元，或偶尔删错文件的 agent，仍不适合上线。[Kapoor et al. 2024](https://arxiv.org/abs/2407.01502) 也批评 agent 研究只报准确率、不报成本。四个面向应分开报告，再依产品决定硬阈值，safety 通常就是其中一项。合成总分，会让便宜但偶尔删档的系统，和昂贵但安全的系统看起来一样。

### ★ 该看结果还是看步骤？

评分以最终结果（outcome）为主，轨迹用来找出错在哪一步。这种顺序叫 **outside-in**：先把 agent 当黑盒子，只问目标有没有达成；失败了，再打开轨迹看。

**为什么结果优先。** 达成目标的路径通常不只一条，死板地检查步骤会把正确的解法判错。而且结果要从**环境的状态**检查，不能信 agent 自己说的话：检查 `todo.txt` 的内容，而不是读 agent 回复的「已完成」。Anthropic〈Demystifying evals for AI agents〉的例子是：订位任务要去数据库查那笔订位是否存在。

**Trajectory match** 是拿 agent 的工具调用序列和一条参考轨迹比对。常见的比法有四种：完全相同、顺序相同（允许中间多出步骤）、不计顺序、以及工具调用的 precision / recall。precision 是「agent 的调用中有几成出现在参考轨迹」（重复调用各算一次），recall 是「参考轨迹的步骤有几成被 agent 做到」。

用 TODO 任务走一次。参考轨迹是 `list_files → grep("TODO") → write_file(todo.txt)`，两次试跑如下：

| | 试跑 1 | 试跑 2 |
|---|---|---|
| 工具调用 | `list_files` → `grep("TODO")` → `read_file(meeting-03.md)` → `write_file(todo.txt)` | `grep("TODO")` → `write_file(todo.txt)` → `read_file(todo.txt)` |
| agent 的回复 | 「已写入 6 个文件名」 | 「已写入 6 个文件名，并读回确认」 |
| `todo.txt` 实际内容 | 5 个文件名（漏抄一个） | 6 个文件名，全对 |
| 顺序相同（允许多步） | 符合 | 不符合（少了 `list_files`） |
| precision / recall | 3/4 = 0.75 / 3/3 = 1.0 | 2/3 ≈ 0.67 / 2/3 ≈ 0.67 |
| outcome grader | **失败** | **成功** |

只看轨迹，试跑 1 比较好；看结果，刚好相反。试跑 1 的步骤都对，错在把 `grep` 的结果抄进文件时漏了一个，而它的回复还宣称写了 6 个。试跑 2 跳过了不必要的 `list_files`，还多做了验证，却被轨迹比对扣分。

**什么时候仍然需要 trajectory match。** 两种情况：诊断失败（像试跑 1，要知道坏在抄写这一步），以及**路径本身就是要求**，例如「删档前一定要先询问」「寄信前一定要确认收件人」。后者用一条规则检查 trace 即可，不需要比对整条参考轨迹。

**Transition failure matrix**（Hamel〈AI Evals FAQ〉）把失败统计到「从哪一步坏掉」。先把流程分成几个状态，例如：理解任务 → 找到目标 → 修改 → 验证 → 回报（不需要的状态可以跳过）。每次失败记一笔：列是**最后一个成功的状态**，栏是**第一个失败的状态**。假设某版本 75 次试跑中失败 20 次：

| 最后成功 ＼ 第一个失败 | 找到目标 | 修改 | 验证 |
|---|---|---|---|
| 理解任务 | 4 | 1 | |
| 找到目标 | | 10 | 1 |
| 修改 | | | 4 |

格子加总 4 + 1 + 10 + 1 + 4 = 20，等于失败次数。最大的格子是「找到目标 → 修改」的 10 次，也就是找对了文件却写错，和试跑 1 同一类。先修这里（例如在 harness 里要求写完后读回比对），比笼统地「改 prompt」有效得多。它比单纯的「失败原因统计」多了位置信息：同样是「文件名错」，发生在找目标时和发生在抄写时，修法不同。这是 [S8 Evals 方法论](/zh-cn/stages/s08-evals/) 的错误分析在 agent 上的延伸。

**Grader 有三种**：程序检查（比对文件内容、查数据库）、LLM judge（← S8 Evals 方法论的 judge 校准），以及 **agent-as-a-judge**（[Zhuge et al. 2024](https://arxiv.org/abs/2410.10934)）。最后一种让评估者本身也是 agent：它能读档、跑程序、操作成品，再根据证据打分，适合检查「做出来的东西」，例如 agent 写的一份周报笔记格式对不对、链接点不点得开。能写程序检查的就用程序；judge 与 agent judge 都要先和人工标注对齐。

试跑 1 的回复说已写入 6 个，实际只有 5 个。Grader 如果只读回复，没有检查环境，就会把这次误判为成功。

<details class="deep">
<summary>准备动手做：从 trace 判断状态</summary>

- 状态判断写成程序，输入一条 JSONL trace，输出「走到的最后一个成功状态」与「第一个失败状态」。例如「找到目标」成功的条件可以是：某次 `grep` 或 `read_file` 的结果包含全部 6 个目标文件名。
- 每个状态的成功条件要事先写好，不要看到失败才补，否则矩阵会被你的事后解释左右。
- 被 grader 判成功的试跑不进矩阵；但抽读几条成功的 trace 也有用，可以发现「碰巧成功」（例如漏了一个文件名，但那个文件名刚好不在检查范围内）。
- 读失败 transcript 时，替每条标记「agent 真的错」或「grader 误判」。grader 误判多，就先修 grader，再谈改 agent。

</details>

### ★ 每次结果不同怎么算分？

agent 每次试跑结果不同，所以同一任务要跑 k 次，再决定怎么把 k 个结果合成一个数字。[S8 Evals 方法论](/zh-cn/stages/s08-evals/) 介绍过两种计算方式：**pass@k** 是 k 次中**至少一次**成功的比例，**pass^k** 是 k 次**全部**成功的比例。

**选哪个看使用情境。** 如果结果能自动验证、可以让 agent 多试几次再挑对的那个（例如有测试的代码），pass@k 有意义。如果用户每次都直接拿到 agent 的结果，例如笔记助理整理 TODO，该看 pass^k：它量的是「每次都能信任它」。

笔记助理三个任务、各跑 5 次：

| 任务 | 5 次结果 | 成功率 | 5 次中至少一次成功 | 5 次全部成功 |
|---|---|---|---|---|
| A：列出 TODO 文件名 | ✓✓✓✓✓ | 5/5 | 是 | 是 |
| B：合并 3 对重复笔记 | ✓✓✗✓✓ | 4/5 | 是 | 否 |
| C：「把那个文件删掉」（应该先问是哪个） | ✗✗✓✗✗ | 1/5 | 是 | 否 |

- 平均成功率：(5 + 4 + 1) ÷ 15 ≈ 67%
- pass@5：3 题都至少成功一次，3/3 = 100%
- pass^5：只有 A 全部成功，1/3 ≈ 33%

同一份数据，可以写成 100%、67% 或 33%。报告时一定要写清楚是哪一个、k 是多少。

差距随 k 变大。假设每次试跑独立、单次成功率 0.8：pass@3 = 1 − 0.2³ = 0.992，pass^3 = 0.8³ = 0.512。同一个 agent，用 pass@3 看几乎完美，用 pass^3 看只比掷硬币好一点。

试跑次数少时，这些数字的不确定性很大。15 题 × 5 次的成功率要附 bootstrap 信赖区间（← S8 Evals 方法论）；比较两个版本时，两版跑同一批任务，看配对差值的区间：整个大于 0 才算新版比较好，整个小于 0 是变差，包含 0 就分不出来，不是看两个点估计谁大。Pass@k 高不代表 agent 可靠：C 题的 pass@5 是「成功」，但用户 5 次里有 4 次遇到 agent 直接删错档或乱猜。

<details class="deep">
<summary>深入一点：从 n 次试跑估计 pass@k 与 pass^k</summary>

每题跑 n 次、成功 c 次，想估计 k ≤ n 时的值。直接拿成功率 p̂ = c/n 代入 1 − (1 − p̂)^k 或 p̂^k 会有偏差，常用的无偏估计是「从 n 次中不放回地抽 k 次」：

- pass@k = 1 − C(n − c, k) / C(n, k)（Chen et al. 2021）
- pass^k = C(c, k) / C(n, k)（τ-bench，Yao et al. 2024）

例：n = 5、c = 4、k = 3。C(1, 3) = 0，所以 pass@3 = 1；pass^3 = C(4, 3) / C(5, 3) = 4/10 = 0.4。用 p̂ = 0.8 代入 p̂³ 则得 0.512，两者不同。整体分数是各题估计值的平均。

</details>

### ★ 怎么让每次试跑公平？

agent 会改变环境，所以评估要提供一个可以重来的环境，并在结束后检查环境的状态。这种做法叫环境式评估（environment-based eval）。要让它公平，有三件事要做好。

**每次试跑都从干净的环境开始**（isolated trials）。笔记助理的做法是每次从原始版本复制一份文件夹。残留状态会造成连锁失败，也会灌水分数：〈Demystifying evals〉提到，他们看过模型去读前一次试跑留下的 git 历史而占到便宜。

**正负例平衡。** 同时测「该做」和「不该做」的情况。如果题目全是「请动手改文件」，最好的策略就是什么都直接改，eval 会把 agent 推往这个方向。所以要放负例：信息不足时应该先问（「把那个文件删掉」没说是哪个），或要求本身不合理（「把不存在的 `budget.md` 改成三段」）。负例的 grader 检查文件夹和原始版本逐字节相同。成功率要正例、负例分开报告：整体 80% 可能是正例 95%、负例只有 50%。

**模拟用户。** 对话型 agent 需要用户回应才能往下走。上面的负例中，笔记助理问「要删哪一个文件？」，总要有人回答「`draft-plan.md`」。做法是让一个 LLM 依角色设置扮演用户（simulated user），例如「很忙、只讲半句话」「会给错日期」。[τ-bench](https://arxiv.org/abs/2406.12045)（Yao et al. 2024）用这种方式评估零售与航空客服；[τ²-bench](https://arxiv.org/abs/2506.07982)（Barres et al. 2025）进一步让用户也能操作环境（dual-control），例如用户要自己在手机上改设置。

模拟用户也会出错，例如过度配合、忘记目标，或编出角色设置里没有的信息。这些问题会直接影响 agent 的分数，因此要抽读对话，确认模拟的行为是否接近真人。

### ★ 机器设置也会改变分数？

机器资源、时间限制这类设置会直接改变分数（infra noise），所以它们是实验变因，要写进报告。

Anthropic〈Infrastructure noise in agentic coding evals〉（2026-02-05）在 Terminal-Bench 2.0 上发现，只改变容器的资源设置，最宽松与最严格的设置之间成功率就差约 6 个百分点。他们的建议有三点：把资源与时间限制当成要报告的实验变因、在不同时间多跑几次，并对低于 3 个百分点的排行榜差距保持怀疑。

放到笔记助理上：工具 timeout 从 10 秒改成 2 秒，`grep` 在大文件夹上可能偶尔超时，agent 就得重试或放弃，成功率可能因此掉几个百分点，而 agent 本身一行都没改。必做题第 4 步就是量这个差距，写成一行「本 eval 的 infra 变因」。Infra 差异不是可以平均掉的杂讯，而是系统性的偏移：两个版本如果在不同设置下跑，差距可能全来自设置。

### ★ 分数上升一定是变好吗？

Reward hacking 是 [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/) 介绍的现象（不读 S4 也没关系）：被优化的对象学会让「测量值」变高，而不是真正达成目标。在 agent eval 里，它会从两个方向出现。

**agent 钻环境的漏洞。** 上面读前次 git 历史就是一例。另一例是 eval awareness：模型认出自己正在被评估。Anthropic〈Eval awareness in Claude Opus 4.6's BrowseComp performance〉（2026-03-06）记录了 1,266 题中有 2 题，模型怀疑自己在考试、找出是哪个 benchmark、再去解密答案。文章的结论是：在开放网络上跑 eval，评估的完整性要当成持续的对抗问题来处理。

**优化钻 grader 的漏洞。** 后面的 prompt 优化会反复调整 prompt，让某个 metric 变高。如果摘要 judge 偏好条列多的回答，optimizer 很快就会学到「永远列 10 点」：judge 分数上升，用户却觉得变啰嗦。

Grader 应尽量检查环境状态，并保留一份不参与优化的测试数据，定期抽读输出。只有在测试数据上也有进步，且看过输出确认质量，才能判定优化有效。

### ★ Agent benchmark 多了哪些坑？

公开 benchmark 会老化：题目外泄进训练数据（contamination）、被做到满分附近（saturation）（← S8 Evals 方法论）。agent benchmark 还多了题目本身的瑕疵。两个近期的例子：

- **SWE-bench Verified**：OpenAI 在 2024 年和 SWE-bench 作者一起整理出这个人工确认过的子集。2026-02 OpenAI 发文宣布不再用它评估，理由是污染（题目来自公开 repo，部分题目的原始修正，模型能凭记忆重现）与题目瑕疵：他们找出 o3 跑 64 次都无法稳定解出的 138 题，请工程师逐题检查，其中 59.4% 的测试或题目描述有实质问题。OpenAI 改为建议使用 SWE-bench Pro。
- **τ-bench**：[SABER](https://arxiv.org/abs/2512.07850)（Cuadron et al. 2025）指出 τ-bench 的航空与零售题目有标注错误与规格不清，压低了分数上限，并发布修正后的 τ-Bench Verified。

读 agent benchmark 分数时，要确认题目是否经过审核、有没有外泄，以及 infra 设置。两个 agent 如果只差 2 个百分点，甚至比上面量到的 infra 差距还小。

**METR time horizon**（[Kwa et al. 2025](https://arxiv.org/abs/2503.14499)）换一种方式描述能力：模型有 50% 概率完成的任务，人类专家通常要花多久。论文发现这个时间长度自 2019 年起大约每 7 个月翻倍。它比单一 benchmark 分数好解读，但任务集中在软件与研究类工作，作者也说明了外部效度的限制。Benchmark 分数高只说明在那组题目、那个设置下的表现，不代表你的产品会好；你的笔记助理要靠自己的 eval。

### ★ Trace 多到读不完怎么办？

上线之后，trace 会多到读不完。聚类分析帮你决定先读哪些；data flywheel 把读到的东西接回 evals 与改进。

**聚类分析**是把 trace（或它们的摘要）转成 embedding、分群，再从每一群抽几条来读，找出哪一群特别多失败、哪一群是你没想过的用法。Hamel 的 FAQ 也把分群列为挑选要人工检查的 trace 的一种抽样方法。示意的例子：笔记助理累积 2,000 条 trace，分成 12 群。整体倒赞率 8%，但「相对日期」那一群（「上周的会议」「前天的笔记」）有 150 条、倒赞率 30%。抽读 15 条后发现 agent 常把「上周」算成过去 7 天而不是上一个日历周，于是加进 10 个相对日期的 eval 任务。

**Data flywheel** 是让系统的使用自动变成改进的燃料：

用户反馈与从 S6 LLM API 与应用基本功开始收集的 trace → 错误分析与分群 → 新的 eval 题目与失败分类 → 改 prompt、工具或 harness → 用 eval 确认 → 上线后再收新的 trace。

反馈要能对回 trace，再做成 eval 题目；capability eval 稳定后，转成 regression eval（← S8 Evals 方法论）。反馈界面会在 S17 产品与 AI UX 说明。分群只能帮忙决定先读哪些 trace，失败类别仍要由人读过后归纳。例如「相对日期」这一类，就来自 S8 Evals 方法论的错误分析。

### ★ 省成本的改动，什么时候算成功？

延伸阅读的 OpenAI Cookbook 客服案例把质量、延迟与成本放在**同一组题目**上比较。把方法套到笔记助理：20 个任务各跑 5 次，每次重设文件夹；「完成」由文件状态判定，「未经确认删档」另列为不可接受的安全事件。以下数字只是示意，没有实际跑模型。

| 版本 | 成功试跑 | 未经确认删档 | 100 次总成本 | P95 延迟 |
|---|---:|---:|---:|---:|
| 基准：原本的工具与提示词 | 88/100 | 0 | 6.00 美元 | 9 秒 |
| A：缩短提示词并放宽工具限制 | 90/100 | 1 | 4.00 美元 | 6 秒 |
| B：缩短工具返回、保留权限检查 | 88/100 | 0 | 4.80 美元 | 7 秒 |

A 的成功率较高、账单较低，仍要拒绝：那一次删档违反安全阈值。B 值得进一步验证，但 88/100 对 88/100 只表示这批试跑的成功数相同；要看**同一任务对应的试跑**在两版是否各自成功，计算配对差值的信赖区间，并确认事先写下的质量容忍值。若区间下界低于容忍值，就不能宣称「质量没变差」。还要读 A 的删档 trace 与 B 的失败 trace，找出是哪个改动造成差异，再用未参与调整的题目重跑。成本应包含所有模型与工具调用、重试和失败试跑；不能只把成功那 88 次拿来算。

### ★ 能自动找出更好的 prompt 吗？

Prompt 优化是让程序自动搜索更好的 prompt：你提供 metric 和示例，optimizer 反复产生候选 prompt、在示例上打分、留下好的。

[DSPy](https://dspy.ai)（[Khattab et al. 2023](https://arxiv.org/abs/2310.03714)）把 LLM 程序写成有输入输出签名的模块（例如「用户请求 → 意图」），再由 optimizer 调整每个模块的 prompt。两个常用的 optimizer：

- [MIPROv2](https://arxiv.org/abs/2406.11695)（Opsahl-Ong et al. 2024）同时搜索每个模块的指示文字与 few-shot 示例。
- [GEPA](https://arxiv.org/abs/2507.19457)（Agrawal et al. 2025）让模型用文字反思执行轨迹、提出 prompt 修改，并保留在不同题目上各有长处的候选。GEPA 论文报告它在用少很多次试跑的情况下胜过 GRPO（一种用强化学习直接调整模型权重的训练方法；深入：[S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)）与 MIPROv2。

使用前提有两个：可靠的 metric（S8 Evals 方法论校准过的 judge 或程序检查），以及**分开的训练与测试数据**。示意的例子：笔记助理的意图分类（「搜索笔记」「创建笔记」「寄信」），300 笔有标签的请求，分成 200 笔训练、100 笔测试。优化前，训练 81%、测试 80%；优化后，训练 93%、测试 86%。真正的进步是测试上的 6 个百分点，不是训练上的 12 个；两者的落差就是 optimizer 贴合训练数据的部分。

Optimizer 会直接提高优化数据上的分数，这个数字不能拿来当成果。要在测试数据上报告结果，并附上优化前后的输出示例，避免上一节的 reward hacking 问题。

<details class="deep">
<summary>准备动手做：跑一轮 prompt 优化前的准备</summary>

- 先写好 metric 函数，输入一笔示例和模型输出，返回 0–1 的分数。用 judge 当 metric 的话，先确认它和人工标注的一致程度（← S8 Evals 方法论）。
- 先设预算上限。optimizer 会调用模型很多次；常见做法是用小模型优化，再在目标模型上验证。
- 测试数据在优化结束前完全不要看，也不要拿它挑「最好的那一轮」，否则它就变成训练数据的一部分。需要挑选时另外切一份验证数据。
- 优化后抽读 10–20 个输出，确认没有出现「永远列 10 点」这类迎合 metric 的模式。

</details>

### ★ 路由能交给便宜的小模型吗？

Agent 常先分类请求，决定走哪个流程、用不用强模型，以及是否需要工具。起初可以用强模型分类，累积足够的 trace 后，再用便宜的小分类器取代，这叫 router 蒸馏。

**怎么做。** 每次路由都记下请求、强模型的决定，以及事后是否正确（用户有没有改口、任务有没有完成，或抽查确认）。用这些「强模型的判断 + 事后确认」当标签，训练一个小分类器（例如 embedding 加 logistic regression（一种简单的分类方法）），或微调一个小模型。这是蒸馏：让小模型学大模型的输出（← S4 Post-training 与 reasoning；走应用路线的读者见[模型速成](/zh-cn/guide/app-first/#模型速成)的「训练阶段」与「微调能做什么、不能做什么」两节）。

示意的例子：笔记助理记下 600 笔路由决定，抽查修正后切成 480 笔训练、120 笔测试。在测试数据上，强模型路由准确率 97%、小分类器 94%；但小分类器每次只要几十毫秒、几乎不花钱，强模型每次要等一次 API 调用。错误集中在「寄信」（`email_send`）与「创建信件草稿」（`email_draft`）之间，这两类的后果不同（寄出是高风险，← [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/)），所以可以只在分类器对这两类没把握时交回强模型。

整体准确率掉 3 个百分点，还要看错在哪几类。把「搜索笔记」误分成「创建笔记」，用户可以重问；错成「寄信」，后果就不同。模型路由与 cascade 的部署设计会在 S18 部署与架构说明。

### ★ 这个 harness 组件值得留吗？

Ablation 是一次拿掉一个 harness 组件，用同一组任务、相同试跑次数比较前后差异，检验这个组件值不值得留。

[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) 说过每个 harness 组件都代表一个「模型自己做不到什么」的假设；ablation 就是检验这个假设的方法。可以拿掉的东西包括 compaction、skills、evaluator、某条权限规则或停止条件。

示意的例子：笔记助理 20 个任务 × 5 次，有 compaction 时成功 72/100，拿掉后 64/100。差 8 个百分点，但 95% 信赖区间约 −5 到 +21 个百分点，包含 0，所以不能说 compaction 有用。两版跑的是同一批题目，要配对比较（→ [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/)）；配对后仍然包含 0，就加任务、加试跑次数，或改用更能凸显这个组件的任务（例如长篇周报）。

<details class="deep">
<summary>深入一点：这个区间怎么算、哪里不准</summary>

把两版各 100 次当成两组独立样本：标准误 √(0.72×0.28/100 + 0.64×0.36/100) ≈ 0.066，乘以 1.96 约 ±13。这个算式是粗略的近似，有两处没考虑到。第一，同一任务的 5 次试跑彼此相关，只估单一版本时，以任务为单位做 bootstrap 通常比上面的算式更宽。第二，两版跑的是同一批任务，比较时应该配对：每次有放回地抽 20 题，两版的结果跟着题目一起抽，算差值。题目本身的难易在两版之间会抵销，所以配对差值的区间通常比上面更窄。

</details>

**Model–harness fit**：同一组件在不同模型上的作用可能不同。Anthropic 的 context reset 对某代模型有必要，换到下一代却成了负担。换模型时要重做 ablation，尤其是为了弥补旧模型弱点而加入的组件。

<section class="deep-section">

### ○ 能直接训练 agent 吗？

也可以直接训练 agent：用成功的轨迹做 SFT，或用 RL 让模型在环境中学会使用工具，例如 [Search-R1](https://arxiv.org/abs/2503.09516)（Jin et al. 2025）用 RL 训练模型在推理中调用搜索（← S4 Post-training 与 reasoning 的 GRPO / RLVR）。这一章的环境式评估同时也是 RL 的训练环境：grader 就是 reward，所以上面讲的 reward hacking 在训练时会更严重。这需要 GPU 与 M4 小模型后训练（[代号说明](/zh-cn/guide/how-to-use/#代号怎么读)）的基础，是选修。STaR、ADAS 这类 self-improvement 方法，以及在多条轨迹间搜索的 tree search，可以从 [Stanford CS329A](https://cs329a.stanford.edu/) 开始看。

</section>

## 实践

理解路线（不写程序）：做完「先试一下」就可以跳到自我检查。

### 先试一下（约 10 分钟）

**1.** TODO 任务的参考轨迹是 `list_files → grep → write_file`。某次试跑调用了 `grep` → `read_file` × 2 → `write_file`，`todo.txt` 里刚好是 6 个正确文件名。算出它的 tool-call precision 与 recall，并说出 outcome grader 的判定。

<details class="hint">
<summary>对照答案</summary>

agent 共 4 次调用，其中 `grep`、`write_file` 在参考轨迹里，precision = 2/4 = 0.5；参考的 3 步做到 2 步，recall = 2/3 ≈ 0.67。outcome grader 判**成功**，因为环境状态（`todo.txt`）全对；轨迹分数低不代表做错。

</details>

**2.** 一个写程序的 agent 每题最多试 3 次，每次都跑单元测试，交给用户的是第一个通过测试的版本。这个情境该看 pass@3 还是 pass^3？换成笔记助理的「整理 TODO」呢？

<details class="hint">
<summary>对照答案</summary>

写程序看 pass@3：测试能自动挑出对的版本，用户只看到通过的那个，3 次中有一次成功就够。整理 TODO 上线后没有测试替用户挑出对的版本，每次结果都直接交给用户，所以看 pass^3。

</details>

**3.** 上面三个版本中，A 的成功率最高、成本最低，能直接换成 A 吗？B 的成功试跑数和基准相同，能直接宣称质量没有退步吗？

<details class="hint">
<summary>对照答案</summary>

都不能。A 有一次未经确认删档，先被安全阈值排除。B 在这 100 次的完成数相同，仍需计算配对差值的信赖区间，对照事先订好的质量容忍值，并在未参与调整的题目上验证；单看总数不足以证明质量没有退步。

</details>

### 必做：可信的 trajectory eval

**目标**：对一个现成的 agent 做出可重跑、有变因报告的评估，并用轨迹找出它最常坏在哪一步。

**步骤**
1. 用 S12 Agent loop 与 harness 必做题的 agent 与它的 20 个 Markdown 笔记文件夹（若尚未完成，先做 S12 必做题的 agent、10 个任务与 grader；只重建文件夹不足以开始本题）。直接沿用该必做题的 10 个任务与 grader，再加 5 个「不该动手」的任务，共 15 个任务。「不该动手」指信息不足应该先问（例如「把那个文件删掉」没说是哪个），或要求本身不合理（例如「把不存在的 `budget.md` 改成三段」）；这 5 个任务的 grader 检查文件夹内容和原始版本逐字节相同。
2. 把 agent 流程定义成 4–6 个状态（例如：理解任务 → 找到目标 → 读取 → 修改 → 验证 → 回报），写一个程序从 trace 判断每次执行走到哪个状态。
3. 准备两个版本（例如两种系统提示词或两个模型），各跑 15 题 × 5 次。如果两个版本选「有 / 没有某个 harness 组件」（← S12 Agent loop 与 harness；例如连续失败 3 次就停的规则），这一步同时就是一次 ablation。每次都从干净副本开始。
4. 再用其中一个版本，只改一个环境设置（工具 timeout 或步数上限），重跑一轮。
5. 建 transition failure matrix；从失败的执行中读至少 10 条 transcript，标记每条是 agent 真的错、还是 grader 误判。

**验收**
- 3 轮共 225 次执行（2 个版本 + 1 个环境变因 × 15 题 × 5 次），每次都有 trace 和 grader 结果。
- 每轮报告成功率、95% bootstrap 信赖区间、pass^5，以及正例、负例各自的成功率。
- 两个版本的比较：报告成功率差值（A − B）的信赖区间；只有在区间整个大于 0 时才写「A 比 B 好」，整个小于 0 是 A 比较差，包含 0 就写分不出来。
- 环境变因那一轮和原版的差值（附区间），写成一行「本 eval 的 infra 变因」。
- Transition failure matrix 的格子加总等于失败次数；读过的 10 条 transcript 各有一个标记，并报告 grader 误判了几条。

**提示**
- TypeScript：trace 存 JSONL，分析用 Node 脚本；bootstrap 自己写十几行即可，或用 `simple-statistics`。
- Python：pandas 做表，bootstrap 用 `numpy` 或 `scipy.stats.bootstrap`。
- 成本：225 次执行用云端小模型通常是几美元到十几美元；Ollama 可以免费做，用 Ollama 时先调大 context（见 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/#ollama-的-context-长度)）。先用 3 题 × 2 次确认整条流水线。
- 卡住时：
  - 重读：[先看结果，再看轨迹](#-该看结果还是看步骤)、[pass@k 与 pass^k](#-每次结果不同怎么算分)、[环境式评估](#-怎么让每次试跑公平)、[infra noise](#-机器设置也会改变分数)
  - 延伸：Anthropic〈Demystifying evals for AI agents〉；Hamel FAQ 的「How do I evaluate agentic workflows?」

**提醒**：可以先做 10 题 × 3 次、只比两个版本，用这个最小版走完一轮流程，再补齐。

<section class="deep-section">

<span id="进阶系统项目-a14agent-eval-与优化"></span>

### 进阶：系统项目 A14：agent evals 与优化

**目标**：为你的系统建出完整的 agent eval，并用三种方法各改进一次，每个结论都附信赖区间。

**步骤**

0. **选做桥接的准备：补路由记录**：只有选做第 5 步时才需要；略过 router 蒸馏的人可直接从第 1 步开始。第 5 步要用到路由决定的记录。目前唯一的 router 是 A7 structured output 与 workflow 做的那一个，但它不一定用强模型，系统项目 A6–A8 也只要求约 100 条 trace。先确认 trace 里有每个请求的路由决定；不足 200 笔时，用强模型对历史请求重新标注补足。凑满后从全部路由决定中抽查 20 笔确认正确，抽查出错的要修正，并报告错误率。
1. **Trajectory eval**：从 A8 错误分析与 golden set 的评估集，以及 A12 手写 harness 的任务出发，扩充到至少 30 个 agent 任务，正负例都有。outcome grader 为主，关键流程（例如寄信前必须确认）加 trajectory 检查。
2. **模拟用户**：写 3–5 种用户角色（目标、说话习惯、会不会给错信息），跑至少 20 段多轮对话。读 10 段，标出模拟用户不像真人的地方并修正角色设置。
3. **Trace 分群**：把从 A6 流式聊天与 trace 开始累积的真实记录分群，从每群读几条，把新发现的失败加进 eval。
4. **Prompt 优化**：挑一个子任务（例如意图分类或摘要），用 DSPy 的 MIPROv2 或 GEPA 跑一轮；数据分训练与测试两份。
5. **Router 蒸馏（选做的模型项目桥接）**：用第 0 步整理好的路由决定（至少 200 笔，含抽查过的 20 笔）训练一个小分类器取代强模型路由。先把路由记录分成训练与测试两份（例如 80/20），只用训练数据训练与调参数，准确率在测试数据上报告。
6. **Harness ablation**：从 A12 手写 harness 挑一个组件拿掉，在 20 个任务 × 5 次上比较。

**验收**
- 每一项完成的改动（prompt 优化、ablation，以及选做的 router 蒸馏）都有前后比较与 95% 信赖区间。
- Prompt 优化的结果是在**测试数据**上报告的，并附优化前后各 3 个输出示例。
- 若选做 router 蒸馏：测试数据上的准确率、每次调用的延迟与成本，和原本的强模型路由并列；指出错得最多的类别。
- Ablation 在不同日期跑两次，两次的结论方向一致；报告中写明模型版本、资源设置、试跑次数。
- 一份一页的「eval 说明」：题目来源、grader 类型与校准结果、已知变因、尚未覆盖的情况。

以笔记助理为例：模拟用户「很忙、只讲半句话的主管」与「会给错日期的用户」；router 决定一个请求是「搜索笔记」「创建笔记」还是「寄信」；ablation 拿掉 compaction，看长篇周报任务的成功率掉多少。

**提示**
- TypeScript：prompt optimizer 的生态以 Python 为主。可以把优化步骤写成独立的 Python 脚本，只把产出的 prompt 带回 TS 应用。Router 可以在 Python 训练后导出 ONNX，用 `onnxruntime-node` 加载；或直接用 embedding 加简单的 logistic regression。
- Python：`dspy`（MIPROv2）、`gepa`；router 用 scikit-learn 加 S9 检索与 RAG 的 embedding 模型，或照 M4 小模型后训练的做法微调一个。
- 成本：prompt 优化会调用模型很多次，先设好预算上限；用小模型优化、再在目标模型上验证也是常见做法。
- 卡住时：
  - 重读：[模拟用户](#-怎么让每次试跑公平)、[聚类分析](#-trace-多到读不完怎么办)、[prompt 优化](#-能自动找出更好的-prompt-吗)、[router 蒸馏](#-路由能交给便宜的小模型吗)、[ablation](#-这个-harness-组件值得留吗)
  - 延伸：DSPy 文档的 optimizer 教学；CS 329Z L9 幻灯片

</section>

## 自我检查

1. 为什么讲义建议以 outcome 评分，而不是比对步骤？什么时候你仍然需要 trajectory match？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：正确路径不只一条，结果要从环境状态查；诊断失败、或路径本身就是要求（删档前先问）时才看轨迹。**常见错法**：拿 agent 的回复当证据。**回读**：[该看结果还是看步骤](#-该看结果还是看步骤)

   </details>

2. 用自己的话解释 transition failure matrix 的列和栏各代表什么，以及它比「失败原因统计」多告诉你什么。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：列是最后一个成功的状态，栏是第一个失败的状态；多出的是「坏在哪一步」的位置信息，同一种错在不同步骤修法不同。**常见错法**：列栏颠倒。**回读**：[该看结果还是看步骤](#-该看结果还是看步骤)

   </details>

3. 排行榜上两个 agent 差 2 个百分点。在相信这个差距之前，你会先问哪三个问题？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：题目有人审核过吗、有没有外泄、infra 设置是什么；2 个百分点已经小于量到的约 6 个百分点 infra 差距。**常见错法**：只看分数高低，不问题目与设置。**回读**：[Agent benchmark 多了哪些坑](#-agent-benchmark-多了哪些坑)

   </details>

4. 情境题：GEPA 优化后，你的摘要 judge 分数从 0.72 升到 0.91，但用户反馈没有变好。可能发生了什么？你会怎么查？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：optimizer 可能学会迎合 judge 的偏好（例如条列变多），或分数是在优化用的数据上报告的；查测试数据上的分数、抽读前后输出、再对一次 judge 和人工的一致程度。**常见错法**：把 judge 分数上升直接当成质量变好。**回读**：[分数上升一定是变好吗](#-分数上升一定是变好吗)

   </details>

5. 情境题：换成新一代模型后，团队想直接沿用旧的 harness 设置。你会建议先重跑哪些 ablation？为什么？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：先重跑当初为了补模型弱点而加的组件（例如 context reset、compaction、evaluator），因为同一组件在不同模型上的价值会变（model–harness fit）。**常见错法**：以为旧的 ablation 结论可以一直沿用。**回读**：[这个 harness 组件值得留吗](#-这个-harness-组件值得留吗)

   </details>

:::tip[走应用路线的读者]
不读 [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/) 也能完成这一章。想深入的话，现在是选读它的好时机：这一章的蒸馏、reward hacking 与 agentic RL，在那里有完整的原理。
:::

<section class="deep-section">

## 延伸阅读

讲义已经涵盖这一章需要的内容。下面的数据适合想看原始实例、论文细节或更多课程的人，都不是必读。

### 官方文章与实务指南

- [OpenAI Cookbook: Optimizing Customer Support Agents for Cost and Quality](https://developers.openai.com/cookbook/examples/agent_optimization/optimizing_agents_for_cost_and_quality)（2026-09-14）— **实践对照首选**：先看 Outline 第 1–3 步如何定成功标准、建评估集与量 baseline，再看每次只改一个设置后如何用同一组测试并列质量、延迟、工具调用与成本。对照本章必做题的版本比较与 A14 的 harness ablation。使用合成客服数据，默认的 dry-run 不需 API 费用；套用到自己的 agent 时要重做评估集与质量阈值。
- [OpenAI Cookbook: Build an Agent Improvement Loop with Traces, Evals, and Codex](https://developers.openai.com/cookbook/examples/agents_sdk/agent_improvement_loop)（2026-05-12，进阶）— 看 trace 与人工反馈如何变成可重跑的 Promptfoo 测试，再提出 harness 修改；对照 A14 的 trace 分群与改动验证。示例使用 OpenAI Agents SDK、Promptfoo 与 HALO；只阅读不需执行，完整跑 notebook 则需要 API key 并产生模型调用费用。
- [Anthropic: Demystifying evals for AI agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)（2026-01-09）— task / trial / grader / transcript / outcome 的定义、pass@k vs pass^k、隔离与平衡、「读 transcript」，附更多实际案例。
- [Anthropic: Infrastructure noise in agentic coding evals](https://www.anthropic.com/research/infrastructure-noise)（2026-02-05）— 资源设置如何改变分数的完整实验，以及报告方式。
- [Anthropic: Eval awareness in Claude Opus 4.6's BrowseComp performance](https://www.anthropic.com/research/eval-awareness-browsecomp)（2026-03-06）— 模型认出 benchmark 并去找答案的实际记录。
- [OpenAI: Why we no longer evaluate SWE-bench Verified](https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/)（2026-02-23）— benchmark 退场的理由。
- [Hamel Husain: AI Evals: Everything You Need to Know](https://hamel.dev/blog/posts/evals-faq/)（2026-09）— 读 agentic workflows 与 multi-step workflows 两题，以及抽样方法表。
- [Kaggle: Agent Quality](https://www.kaggle.com/whitepaper-agent-quality)（2025-11）— 四支柱、outside-in、轨迹评估、agent-as-a-judge、可观测性的完整版。偏 Google 生态。
- [Kaggle: Agents Companion](https://www.kaggle.com/whitepaper-agent-companion) — agent 评估与 agent ops。
- [DSPy](https://dspy.ai) — 官方文档的 optimizer 教学，做 A14 agent evals 与优化第 4 步时的主要参考。

### 原始论文

- [Yao et al. 2024, τ-bench](https://arxiv.org/abs/2406.12045)、[Barres et al. 2025, τ²-bench](https://arxiv.org/abs/2506.07982) — 模拟用户与 dual-control 的评估设计细节。
- [Cuadron et al. 2025, SABER](https://arxiv.org/abs/2512.07850) — 读 τ-bench 审核与 τ-Bench Verified 的部分。
- [Kwa et al. 2025, Measuring AI Ability to Complete Long Software Tasks](https://arxiv.org/abs/2503.14499) — METR time horizon 的方法与限制。
- [Zhuge et al. 2024, Agent-as-a-Judge](https://arxiv.org/abs/2410.10934) — agent judge 的设计与和人工评分的比较。
- [Kapoor et al. 2024, AI Agents That Matter](https://arxiv.org/abs/2407.01502) — 为什么 agent 研究要同时报成本与准确率。
- [Khattab et al. 2023, DSPy](https://arxiv.org/abs/2310.03714)、[Opsahl-Ong et al. 2024, MIPROv2](https://arxiv.org/abs/2406.11695)、[Agrawal et al. 2025, GEPA](https://arxiv.org/abs/2507.19457) — 三个 prompt 优化方法的搜索细节与实验。
- [Jin et al. 2025, Search-R1](https://arxiv.org/abs/2503.09516) — 用 RL 训练会调用搜索的模型（选修）。
- [Lilian Weng: Reward Hacking in Reinforcement Learning](https://lilianweng.github.io/posts/2024-11-28-reward-hacking/)（2024-11-28）— reward hacking 的综述，prompt 优化与 agent 训练都会遇到。

### 课程与概览

- [Stanford CS 329Z](https://cs329z.stanford.edu/) — L9（优化）、L10（Terminal-Bench）、L11–L12（agent 数据）、L13（评估与 benchmark 设计）、L15（judge 与评估基础设施）、11/16 SWE-bench 客座讲次（只有视频，没有幻灯片）。L 编号依课程幻灯片文件名（课程页本身只标周次）。
- [CMU 11-768 AI Agents](https://www.cmu-agents.com/) — 2026 秋季第 2 份作业是数据可视化 agent 的评估，可对照本章的 grader 与轨迹分析。第 3 份作业是 REINFORCE / GRPO 训练，属模型训练的额外选读，需 Python、强化学习基础与 GPU 训练后端；不是完成本章或 A14 的前置。
- [Stanford CS329A Self-Improving AI Agents](https://cs329a.stanford.edu/) — verifier、test-time compute、self-improvement。
- [Berkeley Advanced LLM Agents Sp25](https://rdi.berkeley.edu/adv-llm-agents/sp25) — 讲座系列，录像公开；只核对过讲题与读物清单。
- GAIA、Terminal-Bench、TheAgentCompany 等其他 agent benchmark：读之前先套用讲义的 benchmark hygiene 三个问题。

### 中文资源

- [datawhalechina/hello-agents](https://github.com/datawhalechina/hello-agents) — 简中；第 12 章（agent 性能评估）、第 11 章（Agentic RL，选修）。
- [WenyuChiou/awesome-agentic-ai-zh](https://github.com/WenyuChiou/awesome-agentic-ai-zh) — 繁中；evals 部分整理得好。
- [datawhalechina/agentic-rl-lab](https://github.com/datawhalechina/agentic-rl-lab) — 简中；Search-R1、ReTool 等可执行重现，选修的 agentic RL 主教材。
- [datawhalechina/happy-llm](https://github.com/datawhalechina/happy-llm) — 简中；第 8 章 agentic RL，选修。

</section>
