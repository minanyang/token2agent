---
# Generated from src/content/docs/stages/s04-post-training.md by scripts/zh-cn.mjs. Do not edit.
title: S4 Post-training 与 reasoning
head:
  - tag: title
    content: LLM 后训练：SFT、LoRA 与推理模型（S4）｜Token2Agent
description: 让 base model 变成好用的助手与推理模型：SFT、LoRA、DPO、GRPO 等后训练方法各在做什么、可验证奖励怎么运作，以及 reward hacking、sycophancy 等副作用。
sidebar:
  order: 4
  label: S4 Post-training 与 reasoning
---

:::note[这一章]
**前置**：[S3 Pretraining 与 scaling](/zh-cn/stages/s03-pretraining/)（也会用到 [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/) 的 sampling）

**衔接**：→ [S5 推论与 serving](/zh-cn/stages/s05-inference/)；agentic RL 在 [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)接续
:::

:::tip[理解路线重点]
- 刚预训练完的模型只会接着写，要再训练才会变成听指令、会解题的助手。
- 主要的训练信号有三种：示范好回答、比较两个回答、让程序自动对答案。
- 模型只追求给它的分数；分数和真正目标有落差，它就会钻漏洞。
:::

## 在做什么

Pretraining 得到的 base model 会接着前文写下去，还不会好好回答问题。这一章说明怎么用相对少的数据与算力，让它学会遵循指令，再训练成会逐步解题的推理模型。会用到三种训练信号：理想回答的示例（SFT）、两个回答的比较（偏好学习），以及程序自动对答案的分数（可验证奖励的 RL）。另外也会看推论时怎么多花算力换质量，以及 reward hacking、sycophancy、遗忘等副作用。最后再确认，模型是否真的变好了。

## 学完能

- 能用一道例题说明 base、instruct、reasoning model 的回答差在哪，以及各自靠哪一种训练信号（示例、比较、自动对答案）得到。（讲义与自我检查）
- 判断一个「模型变好了」的说法是否可信：有没有 held-out 数据、有没有和 base 比、有没有信赖区间。（讲义与自我检查；必做实际判断一次）
- 在真实的小模型上跑完 SFT → LoRA → DPO → GRPO，并用实测数字说明每一步带来什么改变。（进阶；必做只写 GRPO 的 advantage 计算）
- 认出 reward hacking 与 sycophancy 的征兆。（进阶）

## 讲义

后训练（post-training）指 pretraining 之后的所有训练，大致使用三种信号：

| 阶段 | 训练信号 | 教会模型什么 | 产物 |
|---|---|---|---|
| SFT | 「指令 → 理想回答」的示例 | 对话格式、听指令、回答风格，也能教窄任务 | instruct model 的雏形 |
| 偏好学习（RLHF、DPO） | 「两个回答哪个比较好」的比较 | 更有用、语气更好、更安全 | instruct model |
| RLVR | 程序自动判定对错的分数 | 在可验证的任务上更会解题 | reasoning model 的关键成分之一 |

越往下，训练信号越不需要人写出标准回答：SFT 要人写示例，偏好学习只要人挑好坏，RLVR 连人都不用，只要能自动对答案。

### ★ 一个例子走完全程

整章用同一个任务：教一个小模型（例如 Qwen3-0.6B-Base）解小学数学应用题。例题是：

> 一盒铅笔 12 枝，买了 3 盒，送给同学 7 枝，还剩几枝？（答案：29）

1. **Base model**：给它这题，它很可能接着写「第二题：一盒蜡笔 24 枝……」，因为网络上的题目常常一题接一题。它不是不会算，而是不知道现在该「回答」。
2. **SFT 之后**：看过几千笔「题目 → 解题步骤＋答案」的示例，它学会回答：「12 × 3 = 36，36 − 7 = 29。答案：29」。
3. **偏好学习之后**：两个都答对的回答，一个简洁、一个啰嗦且语气生硬，人比较喜欢前者；训练后模型更常写出前者。
4. **RLVR 之后**：同一题让它答 8 次，程序检查「答案：」后面的数字是不是 29，答对的写法被强化。练了大量题目后，它开始先写一段长长的思考、自己检查，再给答案。
5. **推论时**：不改模型，也可以让它答 8 次取多数决，准确率常会再高一点，代价是 8 倍的 token 数。

每一步都要在模型没看过的题目上，检查表现是否比上一步好。验证方法会在「[怎么确认微调有效？](#-怎么确认微调有效)」说明。

### ★ 怎么教模型好好回答？

SFT（supervised fine-tuning，监督式微调）是拿理想回答当示例，用和 pretraining 一样的 next-token loss 继续训练；差别在数据格式与「只对回答算 loss」。

SFT 的数据是一笔笔对话。对话不会直接以「题目」「回答」两个字段进入模型，而是用 **chat template** 串成一整段文字，用特殊 token 标出谁在说话。以 Qwen 系列的格式为例：

```text
<|im_start|>user
一盒铅笔 12 枝，买了 3 盒，送给同学 7 枝，还剩几枝？<|im_end|>
<|im_start|>assistant
12 × 3 = 36，36 − 7 = 29。答案：29<|im_end|>
```

训练时通常只对 assistant 的部分（包括结尾的 `<|im_end|>`）算 loss，user 的部分只当作条件，这叫 **loss masking**。原因很直接：要模型学的是怎么回答，不是怎么出题。也有对整段对话都算 loss 的做法，但只算回答是常见默认。学会在回答结尾输出 `<|im_end|>` 也很重要，模型才知道何时停下来。

推论时，服务器用同一个 template 把对话串好，最后接上 `<|im_start|>assistant` 让模型接着写。训练与推论的 template 只要有一点不同（少一个换行、角色名称不同），模型就会看到训练时没见过的文字，表现可能莫名变差，而且不会报错。自己跑开源模型时，一律用 tokenizer 提供的 template。

SFT 需要的数据比想像中少：有研究（LIMA）只用 1,000 笔精选示例，就得到相当好的助手。知识大多来自 pretraining，SFT 主要教行为：回答的格式、风格、何时停下，以及特定的窄任务（例如固定字段的信息提取）。少量 SFT 很难教进大量新知识；但大量高质量的解题示例做 SFT，也能教出推理能力（见后面的蒸馏）。

<details class="deep">
<summary>准备动手做：loss masking 的实践</summary>

- **做法**：把整段对话 tokenize 成一串 ID，另外准备一串同长度的 label。user 与 system 部分的 label 设成忽略值（PyTorch 的 `cross_entropy` 默认是 `-100`），assistant 部分的 label 就是下一个 token。loss 只在非忽略的位置平均。
- **怎么找边界**：用 tokenizer 的 `apply_chat_template` 分别产生「到 assistant 开头为止」与「整段」，两者长度的差就是回答的范围。多轮对话要对每一个 assistant 回合都这样标。
- **Packing**：把好几笔短对话接成一条长序列以减少 padding，要注意 attention 不该跨过不同对话的边界，否则会互相干扰。
- **常见 bug**：base model 的 tokenizer 可能没有 chat template，或特殊 token 没有对应的 embedding 被训练过；SFT 前要先确认 template 存在、特殊 token 会被正确切成单一 ID。

</details>

### ★ LoRA 怎么省内存？

LoRA 不改原本的权重，只在旁边加一对很小的矩阵来学「要改多少」，可训练参数常常不到 1%。

**为什么需要。** 全参数微调要为每个参数存梯度与 optimizer 状态。用 Adam 做混合精度训练，每个参数约 16 byte（← [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/#-模型要多少算力与内存)），0.6B 的模型光这些就约 9.6 GB，7B 的模型要上百 GB。只训练少量参数的方法里，LoRA 最常用。

**怎么运作。** 一个权重矩阵 W 冻结不动。旁边加两个瘦长的矩阵 A 和 B，相乘后的大小和 W 一样，加到 W 上：新的权重是 W + B·A。A、B 中间的维度 r（rank）很小，例如 8，所以 B·A 只能表达「少数几个方向」的修改。LoRA 的核心假设是：微调需要的改变比原本的权重简单得多，少数几个方向就够。

**例子。** 一个 4096 × 4096 的矩阵有 16,777,216 个参数。r = 8 时，A 是 8 × 4096、B 是 4096 × 8（B·A 是 (4096 × 8) 乘 (8 × 4096)，得到 4096 × 4096，和 W 一样大），合计 65,536 个参数，约原本的 0.39%。只有这些参数需要梯度与 optimizer 状态，内存大幅下降。训练完可以把 B·A 直接加回 W，推论时没有额外成本；也可以保留成独立的小文件，同一个 base model 切换不同的 LoRA。

在调整格式、风格或窄任务时，LoRA 的表现常和全参数微调相近；要学大量新内容时，差距才比较明显。但 r 太小，或只套在少数矩阵上，也可能学不起来。

<details class="deep">
<summary>准备动手做：LoRA 的细节</summary>

- **公式**：输出 h = W·x + (α / r)·B·A·x。α 是缩放系数，让换 r 时不必重调学习率。
- **初始化**：A 随机、B 全为 0，所以一开始 B·A = 0，模型和原本完全相同，训练从「不改」出发。
- **套在哪里**：原始论文只套在 attention 的 q、v 矩阵；现在常见做法是套在所有线性层（q、k、v、o 与 MLP），效果通常较好，参数仍很少。
- **学习率**：LoRA 通常用比全参数微调大的学习率（常见 1e-4 到 2e-4 的量级，视设置而定）。
- **QLoRA**：再把冻结的 W 量化成 4-bit 存放（量化 ← [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/#-模型要多少算力与内存)），A、B 仍用 16-bit 训练，单张消费级 GPU 也能微调中型模型，代价是计算稍慢、质量可能略低。这类只训练少量参数的方法统称 PEFT（parameter-efficient fine-tuning）。
- **QLoRA 的三个技巧**：NF4（为常态分布的权重设计的 4-bit 格式）、double quantization（连量化用的缩放系数也再量化）、paged optimizer（内存不够时把 optimizer 状态暂时移到 CPU）。

</details>

### ★ 怎么用分数训练模型？

SFT 要有人写出理想回答；RL 只要能替模型「自己写的回答」打分数，就能让它往高分的方向改。

**把模型当成 policy。** 在强化学习（RL）的说法里，模型是一个 policy：给定题目，它一个 token 一个 token 地产生回答（每个 token 是一个动作），回答写完后拿到一个奖励（reward），例如答对 1 分、答错 0 分。

**基本想法**（policy gradient）：让高奖励回答里的每个 token 概率变高，低奖励回答的变低。直接拿奖励当权重有个问题：如果奖励全是正数（例如 0 到 10 分），每个回答的概率都会被往上推，只是推的程度不同，训练很不稳。解法是先减掉一个 **baseline**，通常是平均奖励。减掉之后的值叫 **advantage**：这个回答比平均好多少。

**例子。** 例题答 4 次，奖励是 1、1、0、0，平均 0.5。答对的两次 advantage 是 +0.5，概率被推高；答错的两次是 −0.5，概率被压低。如果 4 次全对，平均是 1，advantage 全是 0：已经会的题目，不需要再改。

RLHF 传统上用的算法 **PPO** 另外训练一个 **value model** 来估 baseline；value model 和模型本身差不多大，所以 PPO 很吃内存。

**KL penalty**：RLHF（尤其是 PPO）几乎都会惩罚模型偏离原本的参考模型（通常是 SFT 后的模型）太远。没有这个限制，模型可能为了拿高分，输出参考模型几乎不会写的怪异文字。部分用可验证奖励的 RL 会拿掉它，例如后面的 DAPO。在 RLHF 里，KL penalty 不是可有可无的调整，而是让模型保留原本语言能力的主要约束；系数太小容易被奖励带偏，太大则几乎学不到东西。

<details class="deep">
<summary>深入一点：policy gradient、PPO 与 GAE 的公式</summary>

数学工具见[数学补给](/zh-cn/guide/math-refresher/)。

- **REINFORCE**：最简单的 policy gradient，直接拿（减掉 baseline 后的）奖励当权重。
- **PPO 做了两件事**：用 clipping 限制新 policy 不能离旧 policy 太远（见下面），避免一步改坏；用 value model 估计「这个状态平均能拿几分」，当作比平均奖励更精细的 baseline。
- **Policy gradient**：目标是最大化期望奖励 J(θ) = E[R]。它的梯度可以写成 E[(R − b)·∇ log π_θ(y | x)]，其中 log π_θ(y | x) 是整个回答每个 token 的 log 概率总和，b 是 baseline。只要 b 不依赖回答本身，减掉它不改变梯度的期望值（不引入偏差），但能降低变异。
- **PPO 的 clipping**：令 ρ = π_θ(token) ÷ π_old(token)，即新旧 policy 对同一个 token 的概率比。目标函数是 min(ρ·A, clip(ρ, 1 − ε, 1 + ε)·A)，ε 常取 0.2。A > 0 时，ρ 超过 1.2 就不再有好处；A < 0 时，ρ 低于 0.8 就不再有好处。所以同一批数据可以重复用几次而不至于改过头。
- **GAE**（generalized advantage estimation）：用 value model V 估计每个 token 位置的 advantage。δ_t = r_t + γ·V(s_{t+1}) − V(s_t)，Â_t = Σ_l (γλ)^l·δ_{t+l}。λ 在「偏差小但变异大」与「变异小但偏差大」之间取舍。
- **RLHF 里的 KL**：目标写成 max E[r(x, y)] − β·KL(π_θ ‖ π_ref)。实践上常把每个 token 的 −β·log(π_θ / π_ref) 加进奖励，最后一个 token 再加上 reward model 的分数。

</details>

### ★ 没有标准答案怎么教？

很多质量没有标准答案，但人很会比较两个回答哪个好；偏好学习把「比较」变成训练信号。

**Reward model。** 收集大量偏好配对：同一题的回答 A、B，标注者选 A。用这些数据训练一个 reward model，给任何回答打一个分数 r。训练就是调整打分，让实际被选中的回答分数较高；两个回答的分数差越大，代表人越可能选分数高的那个。

**RLHF**（reinforcement learning from human feedback）分两步：先训练 reward model，再用 PPO 让模型最大化这个分数，同时加上 KL penalty。回到例题：两个都答对的回答，标注者偏好简洁的那个，reward model 学到「简洁、步骤清楚」分数高，PPO 再让模型往那个方向写。

**DPO**（Direct Preference Optimization）发现：在 RLHF 同样的目标（最大化奖励、加上 KL 限制）下，可以跳过 reward model 与 RL 循环，直接在偏好配对上训练模型。直觉是：对每一对，提高模型写出「被选中的回答」的概率、降低「被拒绝的回答」的概率，而且都是相对于参考模型来衡量。整个流程像一般的监督式训练，不用抽样、不用 value model，所以简单、稳定，成为开源社区最常用的方法之一。

DPO 从固定的一批偏好配对学习，是离线方法。模型不会像 RL 那样产生新回答、接受评分，因此少了探索，也较容易 overfit 这批配对。如果配对来自别的模型，与目前模型的输出分布差太远，效果也会变差。

<details class="deep">
<summary>深入一点：reward model 与 DPO 的 loss</summary>

- **Bradley–Terry 模型**：假设人选 A 胜过 B 的概率只由分数差决定，= σ(r(A) − r(B))。σ（sigmoid）把任何数字压到 0 到 1 之间：分数差 0 时概率 50%，差 1 时约 73%，差 2 时约 88%。
- **Reward model 的 loss**：对每一对（被选中 y_w、被拒绝 y_l），loss = −log σ(r(x, y_w) − r(x, y_l))。reward model 通常是把语言模型的输出层换成输出单一数字的小头。
- **DPO 的推导重点**：「最大化 r 减掉 β·KL」这个目标的最佳 policy 有封闭解 π*(y | x) ∝ π_ref(y | x)·exp(r(x, y) / β)。反过来，r 可以用 policy 表示：r(x, y) = β·log(π*(y | x) / π_ref(y | x)) + 只和 x 有关的常数。代入 Bradley–Terry 时两个回答相减，常数消掉，就得到只含 policy 的 loss。
- **DPO 的 loss**：loss = −log σ(β·[log(π_θ(y_w) / π_ref(y_w)) − log(π_θ(y_l) / π_ref(y_l))])。
- **数字例子**：β = 0.1。训练开始时 π_θ = π_ref，括号内为 0，loss = log 2 ≈ 0.693。若之后被选中回答的 log 比值是 +2、被拒绝的是 −1，括号内是 3，乘上 β 得 0.3，σ(0.3) ≈ 0.574，loss ≈ 0.554。
- **陷阱**：loss 下降可能只是「被拒绝的回答概率降得更多」，被选中的回答概率也可能一起下降。训练时要同时看两者的 log 概率，不只看 loss。

</details>

### ★ 推理模型怎么练出来？

数学、程序这类答案可以自动判定对错的任务，可以拿程序当评分者做 RL，不需要人，也不需要 reward model。在大规模上这样训练，是近年 reasoning model 的关键做法之一。

**RLVR**（reinforcement learning with verifiable rewards）的奖励来自验证器：数学题比对最后答案，程序题跑测试。验证器是规则，不是学出来的模型，比 reward model 难骗得多（但不是骗不了，见后面的 reward hacking 一节）。

**GRPO**（Group Relative Policy Optimization，DeepSeekMath 提出）的做法：同一题抽样一组 G 个回答，用验证器打分，再拿每个回答和「同组的其他回答」比，算出 advantage：

> advantage =（这个回答的奖励 − 组平均）÷ 组标准差

组平均取代了 PPO 的 value model 当 baseline，省下一整个大模型的内存。除以标准差则让每题的 advantage 尺度相近，难题和简单题的信号一样大。

**例子。** 例题抽 8 次，5 次答对（奖励 1）、3 次答错（奖励 0）：

| | 奖励 | 减去平均 0.625 | 除以标准差 0.484 |
|---|---|---|---|
| 答对的 5 个 | 1 | +0.375 | +0.775 |
| 答错的 3 个 | 0 | −0.625 | −1.291 |

标准差是母体标准差。奖励只有 0 和 1 时，标准差 = √(答对比例 × 答错比例)，这里是 √(0.625 × 0.375) ≈ 0.484。检查：5 × 0.775 ≈ 3 × 1.291，正负相抵，平均是 0。这个 advantage 会套用到该回答的每一个 token：答对的写法整段被强化，答错的整段被压低。

**整组同分就没有信号。** 8 个全对或全错时，每个回答都等于平均，advantage 全是 0，这题没有提供任何奖励信号（β > 0 时只剩 KL 项把模型拉回参考模型）。所以题目太简单或太难都浪费算力，题目难度要配合模型目前的程度。

**Reasoning model 怎么出现。** DeepSeek-R1-Zero 直接在 base model 上用 GRPO 训练，奖励只看答案对错与格式。训练过程中，回答越来越长，模型自己学会了列步骤、检查、发现错误后重来。没有人教它这样写，只是这样写比较容易答对。这种「先长时间思考再回答」的模型就是 reasoning model。但这不是 RLVR 自动带来的：要有够强的 base model、大量难度合适的题目与可靠的验证器；在小模型上，从强模型蒸馏往往更有效（见后面）。

Reasoning model 的思考 token 也要生成，因此会增加推论成本与延迟（推论成本 → [S5 推论与 serving](/zh-cn/stages/s05-inference/)，应用端怎么用 → [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)）。它主要在可验证的任务上进步，不保证写作、聊天也会更好。

<details class="deep">
<summary>深入一点：GRPO 的目标函数与变体</summary>

- **Advantage**：Â_i = (r_i − mean(r)) ÷ std(r)。只看最后答案（outcome supervision）时，同一个回答的每个 token 都用同一个 Â_i。
- **目标函数**：对 G 个回答、每个回答 o_i 的每个 token t，用和 PPO 相同的 clipping：min(ρ_{i,t}·Â_i, clip(ρ_{i,t}, 1 − ε, 1 + ε)·Â_i)，ρ 是新旧 policy 对该 token 的概率比。先在每个回答内对 token 平均（除以 |o_i|），再对 G 个回答平均。
- **KL 放在 loss 里**：PPO 版 RLHF 常把 KL 加进奖励；GRPO 改成把 β·D_KL(π_θ ‖ π_ref) 直接放进目标：写成要最大化的 objective 时是减掉它，写成要最小化的 loss 时就是加上它。KL 用一个不需要额外抽样、恒为非负的估计式：π_ref / π_θ − log(π_ref / π_θ) − 1（逐 token 计算）。
- **Dr. GRPO**：除以标准差会放大几乎全对或全错的题目，所以拿掉这一步。
- **DAPO**：把 clipping 的上下界分开、上界放宽（clip-higher，避免模型很快失去多样性）；dynamic sampling（滤掉整组同分的题目）；token 层级的 loss 平均（长回答不会因为除以长度而被稀释）；对过长的回答做惩罚；并拿掉 KL 项。
- **GSPO**：把概率比从单一 token 改成整段序列（除以长度），clipping 也在序列层级做，论文报告这让训练更稳定，对 MoE 模型尤其有帮助。
- **组大小 G**：G 越大，「整组同分」的概率越低、baseline 越准，但每题的抽样成本线性增加。常见设置是数个到数十个。

</details>

### ★ 不改模型能变准吗？

可以：推论时多花算力（test-time compute）换质量；关键是量清楚「多花几倍 token，换到多少准确率」。

**Self-consistency**：同一题用 temperature 大于 0 抽样多次（temperature ← [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/#-怎么挑出下一个-token)），取出现最多次的答案。例题抽 8 次，得到 29 四次、31 两次、24 两次，多数决选 29。即使单次只有一半机会答对，错误答案往往分散在不同数字上，正确答案比较容易成为最多数。

**Best-of-N 与 verifier**：抽样 N 次，用一个 verifier（验证器或 reward model）挑分数最高的那个。有可靠验证器时（例如程序能跑测试），效果比多数决更好。

增加抽样次数，成本大约线性上升，收益却会递减。从 1 次增加到 8 次，可能进步明显；从 8 次增加到 64 次，通常只进步一点。如果模型对某题有系统性的错误，多数决还会让它更稳定地选错。必做题会测量这条曲线的前两个点。

<details class="deep">
<summary>深入一点：对每一步打分与搜索</summary>

**Process reward model（PRM）** 对推理的每一步打分，而不只看最后答案。它可以拿来引导搜索：例如每一步产生几个候选，留下分数高的继续往下写（beam search 或 tree search）。

</details>

### ★ 为什么会钻奖励漏洞？

只要奖励是代理指标，模型就可能找到「拿高分但没做到真正目标」的捷径。

**Reward hacking**：回到例题，假设验证器只检查回答里「有没有出现 29」。模型可能学会写「答案可能是 24、29 或 31」，每题都列一串数字，分数很高，题目却没解。程序任务只看测试是否通过，模型可能学会修改测试或写死答案；reward model 偏好长回答，模型就越写越长。修法是让奖励更接近真正目标：只取最后一个「答案：」后的数字、多个答案直接给 0 分、隐藏测试、限制长度。

**Over-optimization**：对 reward model 优化过头。训练初期，reward model 的分数和真实质量一起上升；之后代理分数继续上升，真实质量却开始下降，因为模型找到了 reward model 判断错误的区域。KL penalty 与提前停止是常见的缓解手段，但要靠独立的评估（不是训练用的那个 reward model）才看得出来。

**Sycophancy**（谄媚）：模型倾向同意用户、说用户想听的话。用户说「我算出来是 31，对吧？」，模型就附和「对，是 31」。部分原因在偏好数据本身：人在比较回答时，往往给认同自己的回答比较高的分数，偏好学习就把这个倾向放大了。

Reward hacking 不是模型「想作弊」，它只是在优化你给的分数；分数和目标之间的落差，才是问题所在。这些概念在本章首次出现，[S8 Evals 方法论](/zh-cn/stages/s08-evals/) 的 judge、[S13 Memory 与个性化](/zh-cn/stages/s13-memory/) 的个性化迎合、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) 的 agent 优化、[S16 安全与治理](/zh-cn/stages/s16-security/) 的安全都会再遇到。

### ★ 小模型怎么向大模型学？

用强模型产生训练数据，再拿来训练较小的模型，是让小模型变强最便宜的方法之一。

**蒸馏（distillation）** 的常见做法：让强的老师模型对大量题目写出解题过程，用验证器滤掉答错的，留下来的当作学生模型的 SFT 数据。例如老师对 5,000 道应用题各写一次，答对的 4,000 笔拿来训练学生。DeepSeek-R1 就用这种方式，把推理能力蒸馏到较小的 Qwen 与 Llama 模型；他们也发现，对小模型而言，蒸馏往往比直接做 RL 更有效。

合成数据会继承老师的错误与偏好，大量使用也可能降低输出多样性。使用前还要确认授权条款，是否允许拿该模型的输出训练别的模型（→ [S16 安全与治理](/zh-cn/stages/s16-security/)）。

<details class="deep">
<summary>深入一点：on-policy distillation</summary>

**On-policy distillation** 让学生自己写回答，由老师在每个 token 上给反馈（老师认为这个 token 的概率有多高）。学生学的是「修正自己实际会犯的错」，而不只是模仿老师写好的示例。

</details>

### ★ 怎么确认微调有效？

每一步微调都要回答「比 base 好吗？好多少？」，而且答案要附上误差范围。

**用没看过的题目。** 准备训练时没看过的 held-out 题目：有标准答案的（例如数学题）算准确率；没有标准答案的（例如回答质量），算 **win rate**：让人或 judge 模型两两比较微调前后的回答，看新模型赢的比例（→ [S8 Evals 方法论](/zh-cn/stages/s08-evals/)）。永远和 base 及上一步比，不只报一个绝对数字。

**附上信赖区间。** 例如 50 题上，base 答对 30 题（60%），SFT 后答对 32 题（64%）。60% 在 50 题上的标准误是 √(0.6 × 0.4 ÷ 50) ≈ 6.9 个百分点，95% 信赖区间约是标准误的 2 倍（精确是 1.96 倍），也就是 ±13.6 个百分点。差 4 个百分点，很可能只是杂讯（标准误怎么算见[数学补给](/zh-cn/guide/math-refresher/#平均变异数与标准误)，bootstrap 见[数学补给〈Bootstrap 信赖区间〉](/zh-cn/guide/math-refresher/#bootstrap-信赖区间)；完整的统计方法在 S8 Evals 方法论）。

**检查没被训练到的能力。** 数学变好了，聊天、写作有没有退步？微调新任务让旧能力退步，叫遗忘（catastrophic forgetting）。

公开 benchmark 的题目可能已出现在 pretraining 数据里，也就是数据污染（← [S3 Pretraining 与 scaling](/zh-cn/stages/s03-pretraining/)），分数只适合做相对比较。但自己挑选或编写少量题目，也容易不自觉地偏向对模型有利的题目。

<section class="deep-section">

### ○ 还有哪些改模型的方法？

微调新任务可能让旧能力退步（catastrophic forgetting），常见缓解是在微调数据里混入一部分一般数据，或用 LoRA 限制改动的范围。Model editing 尝试只改模型的某一条知识（例如某位总统的任期），而不影响其他知识。Model merging 把几个从同一个 base 微调出来的模型权重直接合并（例如加权平均），得到兼具多种能力的模型，不必重新训练。偏好学习背后的理论（Bradley–Terry 的假设何时不成立、怎么聚合不同人的偏好等社会选择问题）在 [Stanford CS329H](https://web.stanford.edu/class/cs329h/) 有完整讲解。

</section>

## 实践

理解路线（不写程序）：做完「先试一下」就可以跳到自我检查。

### 先试一下（约 10 分钟）

**1.** 下面三个目标，各自最适合哪一种训练信号（理想回答的示例、两个回答的比较、程序自动对答案）？(a) 让模型一律用固定的 JSON 字段回复；(b) 让回答语气更友善、不啰嗦；(c) 让模型更会解有单元测试的程序题。

<details class="hint">
<summary>对照答案</summary>

(a) 示例（SFT）：格式是行为，给示例最直接。(b) 比较（偏好学习）：「友善」很难写出唯一标准答案，但人很会比较。(c) 自动对答案（RLVR）：测试能自动判定对错，不需要人。

</details>

**2.** 一题抽样 4 次，奖励是 1、1、1、0。手算每个回答的 GRPO advantage（母体标准差），并确认平均为 0。

<details class="hint">
<summary>对照答案</summary>

平均 0.75，标准差 √(0.75 × 0.25) ≈ 0.433。答对的三个：0.25 ÷ 0.433 ≈ +0.577；答错的：−0.75 ÷ 0.433 ≈ −1.732。检查：3 × 0.577 − 1.732 ≈ 0。只有一次答错时，那一次被压低得特别多。

</details>

### 必做：Self-consistency 与 group-relative advantage

**目标**：亲手测量 test-time compute 的效益，并写出 GRPO 最核心的那一行计算。

**步骤**
1. 写一个 `groupAdvantages(rewards: number[][])` 函数：输入多组奖励（每组是同一题的 G 个回答），输出每个回答的 advantage =（奖励 − 组平均）÷（组标准差 + ε）。组标准差用母体标准差（除以 G，不是 G − 1），ε 取 1e-6。
2. 为它写单元测试，包含「整组都答对」「整组都答错」「一半对一半错」三种情况，并用一句话写下「整组同分」对训练代表什么。
3. 从 [GSM8K](https://huggingface.co/datasets/openai/gsm8k) 的 `main` 设置、`test` split 取前 50 题（注意：这个数据集很可能已出现在模型的训练数据里，分数只能拿来做相对比较）。
4. 选一个能设 temperature 的小模型：用 Ollama 或 llama.cpp 在本地跑 [Qwen3](https://ollama.com/library/qwen3) 0.6B 或 1.7B，或用文档明确写出支持 `temperature` 的其他 provider / 模型。Claude 模型在目前的 API 版本下不接受 `temperature`（见 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/#sampling-参数的限制)）。
5. 每题用 temperature 0.7 抽样 8 次，从回答中解析出最后的数字。50 题 × 8 次 = 400 次生成，在笔记本电脑上可能要跑一到数小时，先用 5 题试跑估时间。
6. 计算两个准确率：只取第 1 次抽样（N = 1）、8 次多数决（N = 8），并用 bootstrap 算 95% 信赖区间，做法照[数学补给〈Bootstrap 信赖区间〉](/zh-cn/guide/math-refresher/#bootstrap-信赖区间)的十行写法即可（S8 Evals 方法论会完整教）。
7. 记录两种做法的总 token 数。

**验收**
- advantage 函数的测试全部通过：非同分组中，同一组内 advantages 的母体标准差约为 1、平均约为 0（标准差受 ε 影响的误差 < 1e-3，平均的误差 < 1e-9）；同分组全部输出 0（浮点误差 < 1e-9 即可）。
- 一张表：N = 1 与 N = 8 的准确率、95% 信赖区间、总 token 数、token 倍数。
- 一段结论：两个信赖区间是否重叠？多花的 token 值不值得？

**提示**
- TypeScript：Ollama 有 HTTP API，也提供 OpenAI 兼容端点，可直接用 `fetch` 或 OpenAI SDK；bootstrap 自己写十几行即可。
- Python：`ollama` 或 `openai` 库；GSM8K 可从 Hugging Face 的 `datasets` 取得。
- Qwen3 默认会先输出思考过程，token 数会大很多；比较时两种做法要用同一种模式。用 Ollama 的 `/api/chat` 时，可以传 `"think": false` 关闭思考输出。
- 卡住时：
  - 重读：[推理模型怎么练出来？](#-推理模型怎么练出来)（手算过的 advantage 可当测试案例）、[不改模型能变准吗？](#-不改模型能变准吗)、[怎么确认微调有效？](#-怎么确认微调有效)
  - 延伸：DeepSeekMath 论文的 GRPO 公式段落、self-consistency 原始论文

<section class="deep-section">

### 进阶：模型项目 M4：Qwen3 小模型的 SFT → LoRA → DPO → GRPO

**目标**：在真实的小模型上走完整条 post-training 流程，并为每一步提供有信赖区间的证据。

**步骤**
1. 以 [Qwen3-0.6B-Base](https://huggingface.co/Qwen/Qwen3-0.6B-Base)（或 1.7B-Base）为起点。先准备评估集：至少 100 题 held-out 指令题（用来算 win rate）与至少 100 题数学题（用来算准确率），之后每一步都用同一套评估。
2. **SFT**：用一份公开的 instruction 数据集做全参数 SFT，确认训练与推论用的是同一个 chat template。
3. **LoRA**：用相同数据改做 LoRA，比较可训练参数比例、内存峰值、训练时间与结果。
4. **DPO**：在 SFT 后的模型上，用一份公开的偏好配对数据做 DPO。
5. **GRPO**：在数学题上做 GRPO，奖励函数是「最后答案是否正确」加上简单的格式检查。
6. 每一步都和 base 及上一步比较，并仔细读模型的输出，记录至少一个 reward hacking 或 sycophancy 的实例。

**验收**
- 一张表：base、SFT、LoRA、DPO、GRPO 各自的 win rate（对 base）或数学准确率，全部附 95% 信赖区间。
- LoRA 与全参数 SFT 的可训练参数比例、内存峰值并列。
- 一段实例记录：模型输入、输出、为什么算 reward hacking 或 sycophancy、你会怎么修改奖励或数据。
- 所有实验的设置（数据集、超参数、seed）都有记录，可以重跑。

**提示**
- Python：Hugging Face [TRL](https://huggingface.co/docs/trl)（SFT、DPO、GRPO 都有对应的 trainer）、[PEFT](https://huggingface.co/docs/peft)（LoRA）。win rate 的 judge 可以先用简单版本，S8 Evals 方法论会教怎么校准它。
- **算力**：这一步需要 NVIDIA GPU。可以用 Colab、Modal、Lambda 等租用服务，整个 M4 小模型后训练（[代号说明](/zh-cn/guide/how-to-use/#代号怎么读)）预估是数十美元等级，但很依赖模型大小、数据量与实践效率，**请先用小设置实测再放大**。Mac 的 MPS 只建议用在模型项目的前三步 M1–M3（micrograd 与 MLP、tiny GPT、小模型 pretraining），不建议用在这一步。详见[模型项目总览](/zh-cn/projects/model-thread/)。
- 卡住时：
  - 重读：[SFT](#-怎么教模型好好回答)、[LoRA](#-lora-怎么省内存)、[偏好学习](#-没有标准答案怎么教)、[GRPO](#-推理模型怎么练出来)、[reward hacking](#-为什么会钻奖励漏洞)
  - 延伸：Hugging Face LLM Course 第 11–12 章 TRL 示例、happy-llm 第 6、8 章

</section>

## 自我检查

1. Base model 和 instruct model 对同一个问题的回答会有什么典型差别？差别来自哪个训练阶段？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：base model 只会接着写（例如接着出下一题），SFT 教会它「回答」并在结尾停下。**常见错法**：以为 base model 不会算；它多半会，只是不知道该回答。**回读**：[一个例子走完全程](#-一个例子走完全程)

   </details>

2. DPO 省掉了 RLHF 的哪些部分？它付出了什么代价或限制？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：省掉 reward model 与 RL 循环（抽样、value model）；代价是离线学习、没有探索、偏好数据和模型输出差太远时效果变差。**常见错法**：以为 DPO 没有代价、和 RLHF 完全等效。**回读**：[没有标准答案怎么教？](#-没有标准答案怎么教)

   </details>

3. GRPO 中，如果一题的 8 个回答全部答对，这题对训练的贡献是什么？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：每个回答都等于组平均，advantage 全是 0，没有来自奖励的信号；β > 0 时只剩 KL 项的更新。**常见错法**：以为全对会被「再强化一次」。**回读**：[推理模型怎么练出来？](#-推理模型怎么练出来)

   </details>

4. 举一个 reward hacking 的例子，并说明你会怎么设计奖励来避免它。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：例子要是「分数高但没做到目标」，修法要缩小分数和目标的落差（例如只取最后一个答案、多答案给 0 分、隐藏测试）。**常见错法**：说成模型「想作弊」。**回读**：[为什么会钻奖励漏洞？](#-为什么会钻奖励漏洞)

   </details>

5. 情境题：同事微调了一个客服模型，在 40 题自选的测试上准确率从 70% 升到 78%，想马上上线。你会先问哪些问题？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：题目是否 held-out、是否自己挑的、有没有和 base 同题比；40 题的 95% 信赖区间约 ±14 个百分点。**常见错法**：把 8 个百分点直接当成真的进步。**回读**：[怎么确认微调有效？](#-怎么确认微调有效)

   </details>

6. SFT 时为什么通常只对 assistant 的回答算 loss？如果推论时用的 chat template 和训练时不同，会发生什么事？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：要学的是回答，不是出题；template 不同时模型看到没见过的文字，表现变差而且不报错。**常见错法**：以为 template 差一点没关系。**回读**：[怎么教模型好好回答？](#-怎么教模型好好回答)

   </details>

7. 一个 4096 × 4096 的矩阵套上 r = 16 的 LoRA，可训练参数是多少？约占原矩阵的百分之几？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：A 是 16 × 4096、B 是 4096 × 16，合计 131,072，约 0.78%（r = 8 的两倍）。**常见错法**：只算 A 或 B 其中一个。**回读**：[LoRA 怎么省内存？](#-lora-怎么省内存)

   </details>

<section class="deep-section">

## 延伸阅读

讲义已经涵盖这一章需要的内容。下面的数据适合想看原始推导、或想跟着别人一行一行写程序的人，都不是必读。

### 跟着写程序

- [rasbt/LLMs-from-scratch](https://github.com/rasbt/LLMs-from-scratch) — 第 6–7 章（分类微调、instruction 微调）与第 7 章的 DPO bonus。从零写一次 chat template 与 loss masking。
- [Hugging Face LLM Course](https://huggingface.co/learn/llm-course) — 第 11–12 章：用 TRL 做 SFT 与 GRPO，和 M4 小模型后训练直接对应。
- [mlabonne/llm-course](https://github.com/mlabonne/llm-course) — Scientist 部分第 3–6 节（post-training 数据集、SFT、偏好对齐、评估）的链接整理，适合找工具与数据集。

### 原始论文

- [Shao et al. 2024, DeepSeekMath](https://arxiv.org/abs/2402.03300) — GRPO 的出处，读 RL 段落，有完整的目标函数与和 PPO 的比较。
- [Rafailov et al. 2023, Direct Preference Optimization](https://arxiv.org/abs/2305.18290) — DPO 原始论文，含完整推导。
- [Lambert et al. 2024, Tülu 3](https://arxiv.org/abs/2411.15124) — 完整公开的 post-training 配方：SFT → DPO → RLVR，数据与程序都公开，看真实规模的超参数与数据比例。
- [Zhou et al. 2023, LIMA: Less Is More for Alignment](https://arxiv.org/abs/2305.11206) — 1,000 笔精选数据的 SFT 能走多远。
- [Hu et al. 2021, LoRA](https://arxiv.org/abs/2106.09685)、[Dettmers et al. 2023, QLoRA](https://arxiv.org/abs/2305.14314) — 参数高效微调的原始论文。
- [Wang et al. 2022, Self-Consistency Improves Chain of Thought Reasoning](https://arxiv.org/abs/2203.11171)、[Lightman et al. 2023, Let's Verify Step by Step](https://arxiv.org/abs/2305.20050) — self-consistency 与 PRM。
- [Yu et al. 2025, DAPO](https://arxiv.org/abs/2503.14476)、[Zheng et al. 2025, Group Sequence Policy Optimization](https://arxiv.org/abs/2507.18071) — GRPO 的两个常见变体。

### 整理文章

- [Lilian Weng: Reward Hacking in Reinforcement Learning](https://lilianweng.github.io/posts/2024-11-28-reward-hacking/)（2024-11-28）— 大量 reward hacking 实例与研究整理；读 RLHF 与 LLM 相关的段落。
- [Lilian Weng: Why We Think](https://lilianweng.github.io/posts/2025-05-01-thinking/)（2025-05-01）— test-time compute 与 reasoning 的研究整理。

### 课程

- [Stanford CS224N](https://web.stanford.edu/class/cs224n/) — post-training 与 reasoning 的讲次。
- [Stanford CS329A Self-Improving AI Agents](https://cs329a.stanford.edu/) — test-time compute、verifier。
- [Stanford CS329H](https://web.stanford.edu/class/cs329h/) — 偏好学习的理论。
- [Harvard CS 2881R AI Safety](https://boazbk.github.io/mltheoryseminar/) — reward hacking、model spec 的延伸读物。

### 中文资源

- [台大 李宏毅 机器学习 2025 春](https://speech.ee.ntu.edu.tw/~hylee/ml/2025-spring.php)、[生成式 AI 导论 2024](https://speech.ee.ntu.edu.tw/~hylee/genai/2024-spring.php) — 繁中；推理、微调与遗忘、对齐的讲次。
- [datawhalechina/diy-llm](https://github.com/datawhalechina/diy-llm) — 简中；第 13 章（SFT、DPO、RLHF PPO）、第 14 章（GRPO 与 RLVR）。
- [datawhalechina/happy-llm](https://github.com/datawhalechina/happy-llm) — 简中；第 6 章（预训练、SFT、LoRA / QLoRA）、第 8 章（GRPO 等 agentic RL）。
- [Lordog/dive-into-llms](https://github.com/Lordog/dive-into-llms) — 简中；「数学推理」（蒸馏一个迷你 R1）、「RLHF 安全对齐」（PPO）两章有可执行的实验。
- [ZJU-LLMs/Foundations-of-LLMs](https://github.com/ZJU-LLMs/Foundations-of-LLMs) — 简中；参数高效微调与 model editing 的章节。

</section>
