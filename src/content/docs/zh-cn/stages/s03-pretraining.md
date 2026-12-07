---
# Generated from src/content/docs/stages/s03-pretraining.md by scripts/zh-cn.mjs. Do not edit.
title: S3 Pretraining 与 scaling
head:
  - tag: title
    content: LLM 预训练与 scaling laws 入门（S3）｜Token2Agent
description: base model 的能力从哪来：pretraining 的数据准备与训练流程、scaling laws 怎么决定模型与数据的大小，以及数据并行、模型并行怎么把训练拆到多张 GPU 上。
sidebar:
  order: 3
  label: S3 Pretraining 与 scaling
---

:::note[这一章]
**前置**：[S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)（也会用到 [S1 神经网络基础](/zh-cn/stages/s01-neural-networks/) 的 AdamW 与 perplexity）

**衔接**：→ [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)
:::

:::tip[理解路线重点]
- 预训练模型（base model）的能力，来自在大量文字上反复练习预测下一个 token。
- 能力和缺陷多半在数据阶段就决定；同样算力下，数据干净常比数量多有用。
- 模型和数据多大要在开训前依预算决定；GPU 加倍也不等于速度加倍。
:::

## 在做什么

S2 Transformer 与 decoding 说明了模型的结构，这一章看参数怎么通过 pretraining 学出来。模型会在大量文字上练习预测下一个 token。讲义依训练流程说明数据准备、训练循环、用 scaling laws 选择模型大小与数据量、把工作分到多张 GPU，以及最后的评估。Base model 的许多能力与缺陷，在准备数据时就已经决定了。

## 学完能

- 能说出一次 pretraining 从准备数据、决定规模到多卡训练的流程，以及每一步在防什么问题。（讲义与自我检查）
- 对「涌现能力」的说法提出正反两面的解读；说出 data / tensor / pipeline 并行与 ZeRO / FSDP 各自在切什么。（讲义与自我检查）
- 解释 base model 的能力从哪里来，以及为什么数据质量比数据量更常是瓶颈。（必做）
- 规划一次小型 pretraining：给定算力，估出合理的模型大小与 token 数。（必做：试算；进阶：实际跑一次）
- 看懂 scaling 曲线图。（进阶）

## 讲义

Pretraining 的训练目标和 [S1 神经网络基础](/zh-cn/stages/s01-neural-networks/)的小模型一样，都是给定前文，预测下一个 token，并以 cross-entropy 计算 loss。但参数从几万增加到几十亿，数据从一本书增加到上兆个 token，就需要处理四件事：

1. **数据**：模型只能学到数据里有的东西，垃圾和重复也会一起学进去。
2. **训练循环**：跑几万步、花几天，中途不能爆掉。
3. **分配**：算力固定时，要大模型少数据，还是小模型多数据。
4. **并行化**：一张 GPU 放不下或跑太慢时，怎么拆。

训练结果是 base model。它擅长接着前文写下去，还不会好好回答问题；这部分要靠下一章的 S4 Post-training 与 reasoning。

### ★ 一笔预算走完全程

假设你有 1.2 × 10²⁰ FLOPs 的算力，要从网页数据训练一个 base model。整章会沿用这个例子。除了依公式计算的结果，其余数字都是教学用的示意值。

1. **决定大小**：上一章学过，训练的计算量约是 6·N·D（N 是参数量，D 是训练 token 数，← [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/#-模型要多少算力与内存)）。依本章 scaling 一节的经验法则「每个参数约 20 个 token」，把 D = 20N 代入：6·N·20N = 120N² = C，所以 N = √(C ÷ 120) = √(10¹⁸) = 10 亿，D = 20N = 200 亿。验算：6 × 10⁹ × 2 × 10¹⁰ = 1.2 × 10²⁰。
2. **准备数据**：需要 200 亿个干净、不重复的 token。原始网页经过过滤和去重，常常只留下一小部分，所以要从好几倍的原始数据开始。
3. **跑训练**：每一步处理 50 万个 token，200 亿 ÷ 50 万 = 4 万步。
4. **估时间与硬件**：假设一张 GPU 实际每秒能做 2 × 10¹⁴ 次运算，1.2 × 10²⁰ ÷ (2 × 10¹⁴) = 60 万秒，约 167 小时；用 8 张 GPU 并行，约 21 小时（还没算通信的损耗）。
5. **评估**：在没看过的数据上量 perplexity，再用一组有标准答案的题目量 exact match。

接下来的讲义分三段读。**第一段，数据**（步骤 2）：「训练数据怎么准备？」。**第二段，训练与 scaling**（步骤 3、1）：「长时间训练怎么不爆掉？」「模型和数据该多大？」。**第三段，多卡训练与验收**（步骤 4、5）：「一张 GPU 不够怎么办？」「怎么知道练得好不好？」。

### ★ 训练数据怎么准备？

模型学到什么，取决于它读了什么（数据工程）。从网络抓来的原始数据大多不能直接用，要经过一条处理流水线。

**来源。** 主要是网页爬取（例如 Common Crawl），再加上代码、书籍、论文、数学等。网页量最大，但质量最杂：导览列、广告、重复模板、机器产生的文字、乱码都有。

**流水线依次是：**

| 步骤 | 做什么 | 1,000 份网页的示意 |
|---|---|---|
| 提取文字 | 从 HTML 取出正文，丢掉菜单、页脚 | 1,000 份 |
| 语言与质量过滤 | 规则（长度、符号比例、重复行太多、语言检测），再用分类器评分 | 剩 300 份 |
| 去重 | 删掉完全相同与几乎相同的文档 | 剩 200 份 |
| 移除个人数据（PII） | 把 email、电话、身分证号等换成占位符 | 200 份，内容屏蔽 |
| 混合 | 决定网页、代码、书籍等各占多少 | 依比例组成训练集 |

比例依来源差很多，但「大部分会被丢掉」很常见。质量分类器的常见做法：拿一批公认的好文字（例如百科、教科书）当正例，随机网页当反例，训练一个小模型替每份文档打分，只留高分的。

**为什么要去重。** 重复的内容会被模型看很多次，容易逐字背下来；同样的算力花在重复数据上也是浪费；还有一个隐藏的问题：评估用的题目如果散落在网络上，可能混进训练数据，分数就失真了（这叫数据污染，→ [S8 Evals 方法论](/zh-cn/stages/s08-evals/)）。

**完全相同的文档用 hash 就能找到：** 每份文档算一个 hash，hash 相同就是重复。麻烦的是「几乎相同」：同一篇文章被转载、只改了几个字，hash 就完全不同。这时要比的是内容重叠多少。

**Jaccard 相似度与 shingle。** 先把文档切成重叠的词组，叫 shingle。以连续 3 个词为一组：

- A：`the cat sat on the mat today` → `the cat sat`、`cat sat on`、`sat on the`、`on the mat`、`the mat today`
- B：`the cat sat on the rug today` → `the cat sat`、`cat sat on`、`sat on the`、`on the rug`、`the rug today`

Jaccard 相似度 = 共同的 shingle 数 ÷ 全部不同的 shingle 数 = 3 ÷ 7 ≈ 0.43。只改了一个词，就有 2 个 shingle 不一样（改中间的一个词会影响 3 个 shingle，这里因为靠近结尾只有 2 个），所以 shingle 的比较对修改很敏感。

**MinHash：用签章估 Jaccard。** 文档很多时，两两比对全部 shingle 太慢。MinHash 替每份文档做一个固定长度的签章：准备 k 个不同的 hash 函数，每个函数把文档的所有 shingle 都算一次，只留下最小值。两份文档在某个 hash 函数下最小值相同的概率，正好等于它们的 Jaccard 相似度（原因见下方展开）。所以 k = 128 时，如果 A、B 的签章有 55 个位置相等，估计值就是 55 ÷ 128 ≈ 0.43。比较两份签章只要比 128 个数字，和文档长度无关。

**LSH：只比较可能相似的文档对。** 签章解决了「比一对很慢」，但 600 份文档（必做题的规模）两两比较仍有约 18 万对，100 万份就有约 5,000 亿对。LSH（locality-sensitive hashing）的 banding 做法：把 128 个值切成 b 段、每段 r 个值，例如 32 段、每段 4 个。只要两份文档有任何一段完全相同，就列为候选对，只对候选对确认相似度。相似的文档很容易至少有一段撞上，不相似的几乎不会（实际比例见下方展开）。调 b 和 r 就是在调「漏抓」和「多比」之间的平衡。

**PII 与混合比例。** PII 通常用规则（正则表达式抓 email、电话格式）加上检测模型，换成 `<EMAIL>` 这类占位符。混合比例对模型擅长什么影响很大。延续例子，200 亿 token 若配成网页 70%、代码 15%、书与论文 10%、数学 5%，数学就是 10 亿 token；如果手上只有 5 亿个不重复的数学 token，就要让它重复看 2 遍（2 个 epoch）。高质量但量少的数据常这样加权，重复太多遍又会开始背诵。

同样的算力下，把一半的垃圾换成干净数据，通常比多抓一倍的垃圾更有效。Base model 的偏见、事实错误和背诵个人数据等缺陷，很多都能追溯到训练数据。

<details class="deep">
<summary>准备动手做：MinHash 为什么有效、误差多大、LSH 的概率</summary>

- **为什么最小值相同的概率是 Jaccard**：把 A ∪ B 的所有 shingle 用同一个随机 hash 排序，最小的那个落在谁身上是随机的。A 和 B 的最小值相同，若且唯若整个联集的最小值刚好是共同的 shingle，概率 = |A ∩ B| ÷ |A ∪ B|。
- **估计的误差**：每个 hash 函数是一次「相同或不同」的试验，标准误约 √(J(1−J)/k)。J = 0.43、k = 128 时约 0.044，所以 k 越大越准，但签章也越长。
- **hash 函数怎么来**：常见做法是先把 shingle 字符串 hash 成一个 32-bit 整数 x，再用 k 组随机的 (a, b) 算 `(a·x + b) mod p`（p 是大于 2³² 的质数），得到 k 个不同的 hash。a·x 可能大到 2⁶⁴，超过 JavaScript number 能精确表示的 2⁵³，在 TypeScript 里要用 BigInt 算。
- **LSH 的候选概率**：一段 r 个值全部相等的概率是 J^r，b 段里至少一段相等的概率是 1 − (1 − J^r)^b。这条曲线是 S 形，转折点大约在 (1/b)^(1/r)。32 × 4 的转折点约 0.42，Jaccard 0.5 的文档对约 87% 会成为候选，Jaccard 0.2 的只有约 5%；16 × 8 约 0.71，在 Jaccard 0.5 时只有约 6% 会成为候选。要配合你的相似度阈值挑 b、r。
- **规模化**：真实流水线把签章算好后，用每段的值当 key 分桶，同一桶里的文档才互相比较，整个流程可以用 Spark 分散执行；数据量在单机范围内，也可以用 DuckDB。

</details>

<details class="deep">
<summary>深入一点：其他数据决策</summary>

- **去重的粒度**：除了整份文档，也有人去掉重复的段落或长句（例如网站的固定声明）。
- **污染检查**：常见做法是比对评估题目和训练数据的 n-gram（例如连续 13 个词）重叠，重叠的就从训练数据删掉或在报告中注明。
- **混合比例怎么定**：常用小模型做实验，比较不同配比在目标任务上的表现，再套到大模型上；训练后段也常提高高质量数据的比例。
- **过滤的副作用**：过滤规则可能系统性地丢掉某些方言、语言或主题，质量分类器会继承「好文字」正例的偏好。

</details>

### ★ 长时间训练怎么不爆掉？

Pretraining loop 本身和 [S1 神经网络基础](/zh-cn/stages/s01-neural-networks/)一样是「前向 → loss → 反向 → 更新」，用的 optimizer 是 AdamW。规模大了之后，三个做法几乎是标准配备，目的都是让几万步的训练不要中途爆掉。

**学习率调度（LR schedule）。** 学习率不是固定的，而是随步数变化：

- **Warmup**：刚开始的参数是随机的，梯度又大又乱，一步走太大会把模型推到很糟的地方。所以前面一小段把学习率从接近 0 慢慢升到目标值。
- **Decay**：后期让学习率逐步变小，模型才能在好的位置附近细调。常见是 cosine decay：照余弦曲线的形状，从最高点平滑降到最低点。

以 4 万步的例子示意：前 2,000 步从 0 升到 3 × 10⁻⁴，之后沿 cosine 曲线降，第 4 万步时降到 3 × 10⁻⁵（最高值的 10%）。

**Gradient clipping。** 偶尔某一批数据会产生特别大的梯度，一步就把参数推坏。做法是算所有梯度合起来的整体大小（norm），超过阈值就整体等比例缩小，方向不变。例如阈值 1.0、这一步的 norm 是 4.0，就把每个梯度乘上 0.25。

**混合精度（mixed precision）。** bf16 每个数只占 2 byte（← [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/#-模型要多少算力与内存)），运算快、省内存，所以前向与反向大多用 bf16。但 bf16 的精度很粗：在 1.0 附近，它能表示的相邻两个数相差约 0.0078。如果某个权重是 1.0、这一步要加 0.0001，用 bf16 存的话，结果还是 1.0，更新直接消失。所以另外保留一份 fp32 的主权重（master weights），更新加在 fp32 上，需要计算时再转成 bf16。

**Loss spike。** 大规模训练最常见的麻烦之一是 loss 突然往上冲。常见的处理是退回最近的 checkpoint、跳过出问题的那批数据、或调低学习率再继续，所以训练时要定期存 checkpoint。

Cosine 调度会依预定的总步数算好学习率，训练结束时已降到很低。想多练一点就直接接着跑，可能因学习率太低而学不动；重新拉高学习率，又会先让 loss 上升。因此，总 token 数要在开始前决定。这也会影响 scaling laws 的结论，下一节会再说明。

<details class="deep">
<summary>准备动手做：公式与训练细节</summary>

- **Cosine 调度**：warmup 之后，第 t 步的学习率 = lr_min + ½ (lr_max − lr_min)(1 + cos(π · 进度))，进度 = (t − warmup 步数) ÷ (总步数 − warmup 步数)，从 0 走到 1。
- **Clipping 的 norm**：把所有参数的梯度摊平接成一个长向量，算它的 L2 长度 ‖g‖。若 ‖g‖ > c，每个梯度乘上 c ÷ ‖g‖。PyTorch 是 `torch.nn.utils.clip_grad_norm_`。
- **数据打包**（packing）：把文档 tokenize 后首尾相接，中间插入 `<|endoftext|>`，再切成固定长度（例如 1,024 个 token）的序列，不用 padding，算力不浪费。
- **Batch size 用 token 数算**：每步的 token 数 = 每步序列数 × 序列长度（× 梯度累积步数）。内存不够时，用梯度累积：跑好几个小批量、梯度加起来，再更新一次。
- **其他调度**：WSD（warmup–stable–decay）在中段维持固定学习率，只在最后一小段衰减，好处是可以从中段的 checkpoint 分支出不同长度的训练，缓解上面「总步数要先决定」的问题。
- **bf16 的精度**：bf16 有 8 bit 指数、7 bit 尾数，所以在 [1, 2) 之间的间距是 2⁻⁷ ≈ 0.0078；范围和 fp32 一样大，不容易溢出。

</details>

### ★ 模型和数据该多大？

Scaling laws 描述 loss 随模型大小、数据量和算力变化的规律。用小模型做实验，就能预测大模型的配置与训练表现。

**幂次关系在图上长什么样。** Kaplan 等人（2020）发现，loss 随模型参数量、数据量、计算量呈现平滑的幂次关系。白话说：算力每多 10 倍，loss 就再降一截，而且每次降的比例差不多。把横轴（算力）和纵轴（loss）都改成对数刻度，这种关系就是一条往右下的直线（怎么读 log–log 图见[数学补给](/zh-cn/guide/math-refresher/#对数尺度与-loglog-图)）。直线的好处是可以外插：在 10¹⁸、10¹⁹、10²⁰ FLOPs 各练几个小模型，画出直线，就能估计 10²² FLOPs 大概会到哪里。

用 Chinchilla 论文拟合出的公式代入数字（公式见下方展开）：每个预算都挑最好的模型大小，loss 从 2.95（1.2 × 10¹⁹）降到 2.57（1.2 × 10²⁰）再到 2.31（1.2 × 10²¹）。loss 有一个降不下去的底（文字本身的不确定性）；扣掉这个底之后，「还能降的部分」每多 10 倍算力大约变成原来的 0.7 倍。

**算力固定时，怎么分给模型和数据。** Hoffmann 等人（2022，Chinchilla）修正了分配建议：在固定算力下，模型参数和训练 token 应该大致等比例放大，经验法则约是每个参数 20 个 token。用同一个公式算本章的预算 1.2 × 10²⁰ FLOPs，每列都满足 6·N·D = 1.2 × 10²⁰：

| 参数量 N | 训练 token D | token ÷ 参数 | 预测 loss |
|---|---|---|---|
| 1 亿 | 2,000 亿 | 2,000 | 2.75 |
| 2.5 亿 | 800 亿 | 320 | 2.62 |
| 10 亿 | 200 亿 | 20 | 2.58 |
| 25 亿 | 80 亿 | 3.2 | 2.64 |
| 100 亿 | 20 亿 | 0.2 | 2.87 |

这张表读起来是一条 U 形曲线：模型太小，再多数据也装不下；模型太大，数据不够，练不到它该有的程度。最低点附近很平，2.5 亿到 25 亿参数（相差 10 倍）的预测 loss 都在 2.58–2.64 之间，所以 20:1 是一个好起点，不是精确答案。Kaplan 当年建议模型要比数据长得快，一个公认的原因是他们没有依每次训练的长度调整 LR schedule，短训练的结果被低估了，正是上一节说的，cosine 调度会依预定的总步数算好学习率。

**为什么很多新模型的 token 数远多于 20 倍。** 20:1 是「训练最省」的配置；但模型训练完要服务用户，每产生一个 token 的推论成本约 2N（← [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/#-模型要多少算力与内存)），模型越小越便宜。如果模型要服务上兆个 token，多花一些训练算力换一个更小、质量相近的模型很划算。所以现在很多模型刻意用远多于 20 倍的 token 训练较小的模型，例如 Meta 公布 Llama 3 的 8B 模型用了超过 15T token 预训练，每个参数将近 2,000 个 token。

**涌现能力的争论。** Wei 等人（2022）提出「涌现能力」：某些能力在模型小于某个规模时几乎为零，超过之后突然出现。Schaeffer 等人（2023）提出反方解读：很多「突然出现」来自评分方式本身是不连续的（例如 exact match 只有全对才给分），换成连续的评分后，进步其实是平滑的。

用数字看反方的论点。假设一个任务要连续做对 5 步才算答对，模型每一步的正确率随规模平滑上升：

| 每步正确率 | 0.5 | 0.6 | 0.7 | 0.8 | 0.9 | 0.95 |
|---|---|---|---|---|---|---|
| 5 步全对的概率 | 0.03 | 0.08 | 0.17 | 0.33 | 0.59 | 0.77 |

每步正确率是稳定地进步，但 exact match 在前半段几乎是 0，后半段才快速窜升，画成图就像「突然会了」。

两派都有道理，这个问题目前仍有争论。Schaeffer 等人也特别声明，他们没有主张模型不可能有涌现能力，只是说之前宣称的例子可能是分析方式造成的。另一方面，有些任务实际使用时本来就只有全对才有用（例如多步骤计算的最终答案）。这时就算底层进步是平滑的，用户看到的仍是「突然会了」。

看到能力突然提升的图时，先看它怎么评分。再把指标换成正确答案概率这类连续数值，检查结果是否仍然突然变好。

<details class="deep">
<summary>深入一点：scaling law 的公式与拟合</summary>

- **Chinchilla 的形式**：L(N, D) = E + A / N^α + B / D^β。E 是降不下去的底，第二项是「模型不够大」的损失，第三项是「数据不够多」的损失。论文 Approach 3 的拟合值是 E = 1.69、A = 406.4、B = 410.7、α = 0.34、β = 0.28，上面两张表的 loss 都是代入这组数字算的，例如 N = 10⁹、D = 2 × 10¹⁰：1.69 + 406.4 ÷ 10^(9 × 0.34) + 410.7 ÷ (2 × 10¹⁰)^0.28 ≈ 1.69 + 0.354 + 0.536 ≈ 2.58。这组数字依赖他们的数据与 tokenizer，换一份数据不能直接套用。
- **三种方法不完全一致**：论文用三种方法估最佳配置。Approach 1 固定模型大小、变化 token 数，取每个算力下 loss 最低的点；Approach 2 固定算力（IsoFLOP）、变化模型大小，找 U 形曲线的底；Approach 3 直接拟合上面的公式。Approach 1、2 得出 N 与 D 随算力约各以 0.5 次方成长；Approach 3 约 0.46 / 0.54，且后续重现研究（Besiroglu et al. 2024）指出这组拟合值不够可靠。细节也不同：用上面的公式算 1.2 × 10²⁰，最低点约在 7 亿参数、每参数约 40 个 token。20:1 是取整后的经验法则。
- **Kaplan 的形式**：分别拟合 L(N)、L(D)、L(C) 三条幂次律，指数约 0.076、0.095、0.050，并建议最佳模型大小随算力约以 0.73 次方成长，比 Chinchilla 的 0.5 快得多。Kaplan 也只计算不含 embedding 的参数。
- **怎么自己拟合**：在 log–log 图上，幂次律是直线，所以对 log(loss − E) 和 log(N) 做线性回归就能估指数；E 未知时要用非线性拟合。规模范围太窄（例如 M3 小模型 pretraining 最大最小只差 4 倍；[代号说明](/zh-cn/guide/how-to-use/#代号怎么读)），估出来的指数杂讯很大。
- **小规模为什么可能不符**：模型很小时，embedding 占参数的比例很高；学习率、batch size 没有对每个大小重新调；数据重复（epoch 超过 1）时，多出来的 token 价值递减。

</details>

### ★ 一张 GPU 不够怎么办？

模型大到一张 GPU 放不下、或训练太慢时，就要把工作拆到多张 GPU。每种拆法都在内存、计算、通信量之间取舍。

**先算内存。** 用 AdamW 做混合精度训练，每个参数大约要 16 byte：bf16 权重与梯度各 2 byte，fp32 主权重 4 byte，AdamW 的两个移动平均各 4 byte（细项见 [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/#-模型要多少算力与内存) 的展开）。这还没算 activation（前向时每层的中间结果，反向传播要用）。

| 模型 | 训练状态 | 一张 80 GB 的 GPU |
|---|---|---|
| 10 亿参数（本章的例子） | 约 16 GB | 放得下，并行只为了加速 |
| 70 亿参数 | 约 112 GB | 放不下 |
| 700 亿参数 | 约 1,120 GB | 远远放不下 |

**Data parallel：复制模型，切数据。** 每张 GPU 都有完整模型，各自处理不同的数据，算完梯度后全部平均，再各自做相同的更新，所以每张 GPU 上的模型始终一样。本章的例子用 8 张 GPU，每步的 50 万个 token 每张分到 6.25 万个。它只能加速，不省内存：每张 GPU 都要放完整的 16 byte × N。

**ZeRO / FSDP：data parallel 的省内存版。** 一般 data parallel 里，8 张 GPU 各存一份一模一样的 optimizer 状态、梯度和权重，非常浪费。ZeRO 让每张 GPU 只负责存 1/8，需要时再从别张 GPU 传过来。70 亿参数、8 张 GPU：一般 data parallel 每张要 112 GB，三样都分散存放后每张只要约 14 GB。代价是通信：每一层计算前要先把权重收集过来，算完再丢掉。PyTorch 的 FSDP（fully sharded data parallel）是同一个想法的实践。

**Tensor parallel：切开一层里的矩阵。** 把一个大矩阵切成几块，例如 4 张 GPU 各负责 1/4 的栏，各自算出结果的一部分再拼起来。每一层都要交换结果，通信非常频繁，通常只在同一台机器里、GPU 之间有高速连接时使用。

**Pipeline parallel：不同的层放不同的 GPU。** 例如 32 层的模型放在 4 张 GPU，每张 8 层，数据像生产线一样一站传一站。问题是生产线刚启动和收尾时，后面或前面的 GPU 在空等；把一批数据切成很多小批（micro-batch）依次送进去，可以减少空等。

大型训练通常把几种一起用：机器内用 tensor parallel，跨机器用 pipeline 和 data parallel（加上 ZeRO）。

每种拆法都要在 GPU 之间传数据，GPU 越多、通信占的比例越高，所以 GPU 加倍不等于速度加倍。ZeRO 省下内存，但每步的计算量不变；省下的内存可以换成更大的 batch，吞吐量可能因此提升，Stage 3 则会多出通信。这些取舍在推论端也会再出现（→ [S5 推论与 serving](/zh-cn/stages/s05-inference/)）。

<details class="deep">
<summary>深入一点：通信方式、ZeRO 三个阶段、pipeline 的空等</summary>

- **All-reduce**：data parallel 平均梯度用的集体通信，每张 GPU 最后都拿到全部梯度的平均。它可以拆成 reduce-scatter（每张 GPU 拿到一段的总和）加 all-gather（把各段发给所有人），ZeRO 就是利用这个拆法。
- **ZeRO 的三个阶段**（以 70 亿参数、8 张 GPU、每参数 16 byte 计）：Stage 1 只分散 optimizer 状态（fp32 主权重与两个移动平均，共 12 byte），每张约 2 + 2 + 12 ÷ 8 = 5.5 byte/参数，约 38.5 GB；Stage 2 再分散梯度，约 2 + 14 ÷ 8 = 3.75 byte/参数，约 26.25 GB；Stage 3 连权重也分散，16 ÷ 8 = 2 byte/参数，约 14 GB。Stage 1、2 的通信量和一般 data parallel 相当，Stage 3 因为要在前向与反向各收集一次权重，通信量约多一半。
- **Tensor parallel 的切法**：MLP 的第一个矩阵按栏切、第二个按列切，中间的非线性可以各自算，一个 MLP 只需要在最后做一次 all-reduce；attention 则按 head 分给不同 GPU。
- **Pipeline 的空等比例**：p 个阶段、m 个 micro-batch 时，空等时间约占 (p − 1) ÷ (m + p − 1)。p = 4、m = 16 时约 16%。
- **Activation checkpointing**：前向时不存所有 activation，只存部分层的输入，反向时再重算一次。用约多三分之一的计算换大量内存。
- **其他维度**：序列很长时把序列切开（sequence / context parallel）；MoE 把不同专家放不同 GPU（expert parallel）。

</details>

### ★ 怎么知道练得好不好？

训练后，先用 perplexity 与 held-out exact match 这两个基本指标判断表现。完整的评估方法在 [S8 Evals 方法论](/zh-cn/stages/s08-evals/)。

**Perplexity。** 在模型没看过的 held-out 数据上算 perplexity（← [S1 神经网络基础](/zh-cn/stages/s01-neural-networks/)），直观理解是「模型平均在几个选项之间犹豫」，越低越好。验证集要在训练前就切出来，而且要和训练数据一起去重，否则等于拿看过的题目考试。

不同 tokenizer 的 perplexity 不能直接比。Perplexity 是「每个 token」的平均，而不同 tokenizer 的一个 token 代表的文字量不同。例子：同一段 1,000 个字符的文字，模型甲的 tokenizer 切成 250 个 token、perplexity 18；模型乙切成 400 个 token、perplexity 12。乙看起来比较好，但换算成整段文字的总 loss：甲是 250 × ln 18 ≈ 723，乙是 400 × ln 12 ≈ 994，甲预测这段文字其实更准。公平的比法是换成每个字符或每个 byte 的 loss（例如 bits-per-byte）。

**Held-out exact match。** 准备一组有标准答案的题目（例如「法国的首都是」→「巴黎」），看模型完全答对的比例。它直接对应「能不能用」，但很粗糙：多一个空白或句号就算错，而且如前面涌现能力的讨论所说，exact match 会让平滑的进步看起来像突然跳升。

<details class="deep">
<summary>准备动手做：换算成 bits-per-byte</summary>

bits-per-byte = 整段文字的总 loss（以 nats 计，也就是每 token 的平均 cross-entropy × token 数）÷ 文字的 UTF-8 byte 数 ÷ ln 2。上面的例子若 1,000 个字符都是 1 byte，甲约 1.04、乙约 1.43。M2 tiny GPT 用的 bits-per-character 是同一个想法，分母换成字符数。

</details>

## 实践

理解路线（不写程序）：做完「先试一下」就可以跳到自我检查。

### 先试一下（约 10 分钟）

1. 手算：两段文字 `a b c d e f` 与 `a b c x e f`，以连续 3 个词为 shingle，Jaccard 相似度是多少？

   <details class="hint">
   <summary>对照答案</summary>

   第一段是 `abc`、`bcd`、`cde`、`def`，第二段是 `abc`、`bcx`、`cxe`、`xef`。共同的只有 `abc`，联集 7 个，1 ÷ 7 ≈ 0.14。只改一个词就碰到 3 个 shingle，所以相似度掉很多。

   </details>

2. 70 亿参数的模型，训练状态约 112 GB。用 ZeRO（optimizer 状态、梯度、权重都分散存放）分到 4 张 80 GB 的 GPU，每张要存多少？放得下吗？

   <details class="hint">
   <summary>对照答案</summary>

   112 ÷ 4 = 28 GB，放得下，但还没算 activation。一般 data parallel 每张都要存完整的 112 GB，放不下。

   </details>

### 必做：MinHash 近似去重

**目标**：实践 pretraining 数据流水线中最核心的一步，并测量它的准确度。

**步骤**
1. 从 Hugging Face 的 [`Salesforce/wikitext`](https://huggingface.co/datasets/Salesforce/wikitext)（设置 `wikitext-2-raw-v1`、`train` split）依次取前 500 个至少 100 个词、且不是标题（不以 ` =` 开头）的段落，每段当一份文档。
2. 自己制造「近似重复」：随机挑 100 份，每份产生一个副本，随机替换、删除或插入 2–5% 的词。记下哪些是真正的重复对，当作标准答案。
3. 把每份文档转成 shingle 集合（连续 3 个词），先用暴力法算所有文档对的真实 Jaccard 相似度。
4. 实践 MinHash：用 k 个 hash 函数，每个取 shingle 集合的最小值，组成签章；两份签章相同位置相等的比例就是 Jaccard 的估计值。
5. 实践 LSH banding：把签章切成 b 段、每段 r 个值，任一段完全相同就列为候选对，只对候选对确认相似度。
6. 试至少 3 组（k, b, r）设置，比较准确度与比较次数。
7. 小试算（不写程序也可以）：给定 10¹⁸ FLOPs 的算力，用 C ≈ 6·N·D 与 Chinchilla 每个参数约 20 个 token 的经验法则，算出建议的参数量 N 与 token 数 D。

**验收**
- 在真实 Jaccard > 0.1 的文档对上，MinHash 估计值和真实 Jaccard 的平均绝对误差小于 0.05（k = 128 时）。只在这些文档对上算，是因为绝大多数文档对的 Jaccard 都是 0，全部一起平均会让误差小到没有意义。
- 在相似度阈值 0.5 下，找出人工重复对的 recall ≥ 0.9，误判对数 ≤ 标准答案对数的 5%。
- 报告 LSH 实际比较的文档对数，与暴力法的约 18 万对（600 份文档两两比较）相比。
- 三组设置的 recall、误判数、比较次数列成一张表。
- 步骤 7 的 N 与 D，附算式。

**提示**
- TypeScript：hash 可以自己实践（例如对 32-bit 整数做 `(a·x + b) mod p` 的一组随机参数），不需要库。`a·x` 会超过 `Number.MAX_SAFE_INTEGER`，用 number 算会静静地出错，要用 BigInt；可以拿一组输入比对 number 与 BigInt 的结果确认。
- Python：先自己写一次，再用 `datasketch` 库对照结果。
- 卡住时：
  - 重读：[训练数据怎么准备？](#-训练数据怎么准备)（含展开里的候选概率公式）、[一笔预算走完全程](#-一笔预算走完全程)（必做步骤 7 用到其中的步骤 1）
  - 延伸：diy-llm 第 11 章的去重段落，或 Stanford CS336 数据讲次的幻灯片

<section class="deep-section">

### 进阶：模型项目 M3：小模型 pretraining 与迷你 scaling 实验

**目标**：亲手跑出一张 loss 对 compute 的 scaling 图，并看到数据去重对结果的影响。

**步骤**
1. 以 rasbt 第 5 章（或 M2 tiny GPT 的模型）为基础，准备一份约数千万 token 以内的训练数据，切出固定的 held-out 验证集。默认用 [`Salesforce/wikitext`](https://huggingface.co/datasets/Salesforce/wikitext) 的 `wikitext-103-raw-v1`（约 1 亿 token，取前数千万）。
2. 选三种模型大小，最大和最小的参数量至少差 4 倍。
3. 每种大小用相同的 LR schedule（warmup + cosine）训练，记录每个 checkpoint 的累积 compute（用 6·N·D 估算）与 val loss。
4. 把三条 loss–compute 曲线画在同一张 log–log 图上。
5. 用必做题的去重程序处理训练数据，在去重前后的数据上用同一个模型大小、同样的 token 数各训练一次。wikitext 这类干净数据本身几乎没有近似重复，去重前后可能没差；可以像必做题一样人工注入 10–20% 的近似重复再比较，或把「没差」当成有效结论并解释原因。
6. 写一段解读：在你的最大 compute 下哪个大小最好？和 Chinchilla 20:1 的估计差多少？为什么小规模实验可能不符合？

**验收**
- 一张三条曲线的 log–log 图，横轴是 FLOPs、纵轴是 val loss。
- 一张表：去重前后的文档数、token 数、val loss。
- 解读段落明确写出你的最佳模型大小、对应的 token 数与参数量的比，以及与 20:1 的差距。

**提示**
- Python：PyTorch；Apple MPS 或 CPU 可以跑百万到千万参数等级的模型。
- 想走完整的现代流程，可以改用 [karpathy/nanochat](https://github.com/karpathy/nanochat)：它有 CPU / MPS 的缩小版脚本（作者说明结果不会好），完整版设计在 8×H100 节点上跑，README 估计约 2 小时、约 48 美元，spot instance 可能更便宜；实际费用依云端价格而定，请先自己试算。
- 算力选择见[模型项目总览](/zh-cn/projects/model-thread/)。
- 卡住时：
  - 重读：[长时间训练怎么不爆掉？](#-长时间训练怎么不爆掉)（cosine 公式）、[模型和数据该多大？](#-模型和数据该多大)（展开说明小规模为什么可能不符）
  - 延伸：Chinchilla 论文的 Approach 1（固定模型大小、变化 token 数），最接近这个实验

</section>

## 自我检查

1. 为什么 pretraining 数据要去重？只做完全相同的去重够吗？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：重复会导致背诵、浪费算力、评估题目污染。转载或小改的文档 hash 完全不同，所以还要近似去重（MinHash）。**常见错法**：以为 hash 去重就抓得到小改的转载。**回读**：[训练数据怎么准备？](#-训练数据怎么准备)

   </details>

2. 自己算一次：算力 1.2 × 10²¹ FLOPs，依 6·N·D 与每个参数 20 个 token，N 与 D 各是多少？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：代入 D = 20N 得 120N² = C，N = √(10¹⁹) ≈ 32 亿，D ≈ 630 亿。**常见错法**：忘了开根号，或把算力直接除以 6。**回读**：[一笔预算走完全程](#-一笔预算走完全程) 步骤 1

   </details>

3. Chinchilla 说「每个参数约 20 个 token」，为什么很多新模型用的 token 数远多于此？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：20:1 只让训练最省；推论成本约 2N，模型要服务大量 token 时，多花训练算力换小模型更划算。**常见错法**：把 20:1 当成「质量最好」的上限。**回读**：[模型和数据该多大？](#-模型和数据该多大)

   </details>

4. 混合精度训练为什么要另外保留一份 fp32 的主权重？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：bf16 在 1.0 附近的间距约 0.0078，很小的更新加上去会直接消失，所以更新要加在 fp32 上。**常见错法**：以为是为了计算更快或避免溢出。**回读**：[长时间训练怎么不爆掉？](#-长时间训练怎么不爆掉)

   </details>

5. 用自己的话说明 Schaeffer 2023 对「涌现能力」的质疑，并说出一个它可能解释不了的情况。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：不连续的评分（exact match）会让平滑的进步看起来像突然出现；但只有全对才有用的任务，用户看到的仍是突然会了。**常见错法**：说成「涌现能力已被证明不存在」。**回读**：[模型和数据该多大？](#-模型和数据该多大) 的涌现一段

   </details>

6. ZeRO 和一般 data parallel 的差别是什么？它用什么换到了内存？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：一般 data parallel 每张 GPU 存完整一份状态；ZeRO 把 optimizer 状态、梯度、权重分散存，拿掉重复的副本。Stage 1、2 的通信量和一般 data parallel 相当，Stage 3 要多花约一半的通信。每步计算量不变，省下的内存可以换成更大的 batch，吞吐量可能提升。**常见错法**：以为 ZeRO 本身减少了计算。**回读**：[一张 GPU 不够怎么办？](#-一张-gpu-不够怎么办)

   </details>

7. 情境题：你在两个不同 tokenizer 的模型上量到 perplexity 分别是 12 和 18，同事据此说第一个模型比较好。你会怎么回应？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：perplexity 是每个 token 的平均，不同 tokenizer 的 token 代表的文字量不同，要换成 bits-per-byte 再比。**常见错法**：直接比数字大小，认定 12 比较好。**回读**：[怎么知道练得好不好？](#-怎么知道练得好不好)

   </details>

<section class="deep-section">

## 延伸阅读

讲义已经涵盖这一章需要的内容。下面的数据适合想看原始研究、或想跟着别人一行一行写程序的人，都不是必读。

### 跟着写程序

- [rasbt/LLMs-from-scratch](https://github.com/rasbt/LLMs-from-scratch) — 第 5 章：在无标注数据上 pretraining，有完整的训练循环、评估与加载预训练权重的代码，M3 小模型 pretraining 可以直接以它为基础。
- [Hugging Face Ultra-Scale Playbook](https://huggingface.co/spaces/nanotron/ultrascale-playbook) — 并行化训练的标准读物，有实测数字与交互图；比讲义多了每种并行方式的通信量分析与组合策略。

### 原始论文

- [Kaplan et al. 2020, Scaling Laws for Neural Language Models](https://arxiv.org/abs/2001.08361) — 第一篇系统性的 LM scaling laws。
- [Hoffmann et al. 2022, Training Compute-Optimal Large Language Models](https://arxiv.org/abs/2203.15556) — Chinchilla 论文；三种估计方法的完整细节。
- [Wei et al. 2022, Emergent Abilities of Large Language Models](https://arxiv.org/abs/2206.07682) — 涌现能力的正方，有大量任务的曲线图。
- [Schaeffer et al. 2023, Are Emergent Abilities of Large Language Models a Mirage?](https://arxiv.org/abs/2304.15004) — 反方；和上一篇一起读。
- [Rajbhandari et al. 2019, ZeRO: Memory Optimizations Toward Training Trillion Parameter Models](https://arxiv.org/abs/1910.02054) — ZeRO 原始论文，三个阶段的内存与通信分析。

### 课程与数据工程

- [Stanford CS336](https://cs336.stanford.edu/) — 2026 春季的数据、scaling 与并行化讲次；适合想深入训练系统的人，需 Python、PyTorch、线性代数与概率。
- [Princeton COS 597R](https://princeton-cos597r.github.io) — 数据策展（data curation）的论文清单，包含 Dolma、FineWeb、DCLM 等数据集论文，想深入数据工程时读。
- [mlabonne/llm-course](https://github.com/mlabonne/llm-course) — Scientist 部分第 2 节（pretraining）的链接整理。

### 中文资源

- [datawhalechina/diy-llm](https://github.com/datawhalechina/diy-llm) — 简中；第 8 章（分布式训练）、第 9 章（Scaling Laws）、第 11 章（数据工程：过滤、MinHash 去重、PII、配比）。
- [RUC《大语言模型》](https://llmbook-zh.github.io/) — 简中；数据准备与预训练的章节。
- [清大 高宏宇 NLP 2026](https://github.com/IKMLab/NTHU_Natural_Language_Processing) — 繁中 / 英文双语。

### 延伸练习

- ○ 熟数据工程的话：把必做题的 MinHash + LSH 改写成 DuckDB 或 Spark 版本，在 [FineWeb](https://huggingface.co/datasets/HuggingFaceFW/fineweb) 的 `sample-10BT` 中取约 10 万份文档跑一次，报告吞吐量与去重比例。

</section>
