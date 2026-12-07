---
# Generated from src/content/docs/stages/s02-transformer.md by scripts/zh-cn.mjs. Do not edit.
title: S2 Transformer 与 decoding
head:
  - tag: title
    content: Transformer 原理：attention 与 decoding（S2）｜Token2Agent
description: Transformer 原理入门：tokenizer、attention 与 GPT 的结构，文字怎么一个 token 一个 token 生成，temperature、top-p 怎么影响输出，以及怎么估算参数量与内存。
sidebar:
  order: 2
  label: S2 Transformer 与 decoding
---

:::note[这一章]
**前置**：[S1 神经网络基础](/zh-cn/stages/s01-neural-networks/)

**衔接**：→ [S3 Pretraining 与 scaling](/zh-cn/stages/s03-pretraining/)。本章属于选修的深入路线；走[应用路线](/zh-cn/guide/app-first/)的人，模型速成已涵盖 S6 LLM API 与应用基本功需要的 token 与 sampling 概念
:::

:::tip[理解路线重点]
- 文字先被切成 token；token 不等于字或词，很多怪现象出自切法。
- 模型每一层都回头参考整段前文（attention），算出下一个 token 的概率。
- 回答是一个 token 一个 token 生成的，每次依规则从概率里挑一个。
:::

## 在做什么

S1 神经网络基础的模型只看固定长度的前文。要让模型同时参考整段前文，又能在 GPU 上并行训练，可以用 Transformer。这一章会沿着模型处理文字的顺序说明：tokenizer 把文字切成 token，经过一层层 attention 与 MLP，得到下一个 token 的概率，再由 decoding 规则挑出一个。最后练习估算模型的参数量、计算量与内存需求。

## 学完能

- 能画出文字到下一个 token 的流程，并解释 attention、mask 与 sampling 各做了什么。（讲义与自我检查）
- 能手算一次 BPE 合并、一个位置的 attention 输出，以及权重在不同格式下占多少内存。（讲义与自我检查）
- 解释 temperature、top-k、top-p 对输出的影响，并为不同用途选择设置。（必做）
- 自己组出一个 Llama 风格的小模型，训练它并生成文字。（进阶）
- 看一份新模型的架构说明（config 或技术报告），说出它和标准 GPT 差在哪里。（进阶；S5 推论与 serving 的必做题也会读 config）
- 给定模型大小，估算参数量、每个 token 的计算量、权重需要多少内存。（进阶；参数量与权重大小在 S5 推论与 serving 的必做题也会练到）

## 讲义

GPT 类模型（decoder-only Transformer）处理文字的流程如下：

<figure>
<svg viewBox="0 0 360 550" width="360" style="max-width:100%;height:auto;display:block;margin:0 auto" role="img" aria-label="GPT 的数据流：token ID 经过 embedding、N 个 block（各含 attention 与 MLP，外加 residual）、最后的 norm、输出层与 softmax，得到下一个 token 的概率" font-size="13" fill="currentColor">
<defs><marker id="s2-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
<g fill="none" stroke="currentColor" stroke-width="1.5">
<rect x="60" y="10" width="240" height="34" rx="6"/>
<rect x="60" y="60" width="240" height="34" rx="6"/>
<rect x="28" y="110" width="304" height="196" rx="8" stroke-dasharray="6 4" opacity="0.7"/>
<rect x="60" y="130" width="240" height="34" rx="6"/>
<circle cx="180" cy="197" r="10"/>
<rect x="60" y="222" width="240" height="34" rx="6"/>
<circle cx="180" cy="279" r="10"/>
<rect x="60" y="340" width="240" height="34" rx="6"/>
<rect x="60" y="390" width="240" height="34" rx="6"/>
<rect x="60" y="440" width="240" height="34" rx="6"/>
<rect x="60" y="490" width="240" height="34" rx="6" stroke-dasharray="6 4"/>
<path d="M180,44 V58 M180,94 V128 M180,164 V185 M180,207 V220 M180,256 V267 M180,289 V338 M180,374 V388 M180,424 V438 M180,474 V488" marker-end="url(#s2-arrow)"/>
<path d="M180,115 H44 V197 H168" stroke-dasharray="3 3" marker-end="url(#s2-arrow)"/>
<path d="M180,212 H316 V279 H192" stroke-dasharray="3 3" marker-end="url(#s2-arrow)"/>
</g>
<circle cx="180" cy="115" r="3"/><circle cx="180" cy="212" r="3"/>
<g text-anchor="middle" stroke="none">
<text x="180" y="32">文字 → tokenizer → token ID</text>
<text x="180" y="82">token embedding（＋位置信息）</text>
<text x="180" y="152">Norm → masked self-attention</text>
<text x="180" y="202">+</text>
<text x="180" y="244">Norm → MLP</text>
<text x="180" y="284">+</text>
<text x="180" y="362">最后一层 Norm</text>
<text x="180" y="412">输出层：向量 → logits</text>
<text x="180" y="462">softmax → 下一个 token 的概率</text>
<text x="180" y="512">decoding 挑一个，接到文字后面再跑</text>
</g>
<g stroke="none" font-size="12" opacity="0.8">
<text x="322" y="298" text-anchor="end">× N 个 block</text>
<text x="48" y="190">residual</text>
<text x="252" y="268">residual</text>
</g>
</svg>
<figcaption>虚线框里的 block 重复 N 次（GPT-2 small 是 12 次）。虚线箭头是 residual 连接：把 Norm 之前的输入 x 直接加到子层的输出上。</figcaption>
</figure>

### ★ 一个例子走完全程

先用一句话「我爱猫」，看模型怎么产生下一个 token。下面的切法和数字都是教学用的示意，不是真实模型的值。

1. **切成 token**：tokenizer 把文字切成「我」「爱」「猫」，查词汇表得到 ID，例如 [12, 85, 47]。ID 只是编号，像座号一样，数字大小没有意义。
2. **查表变成向量**：模型有一张 embedding 表，每个 token 一列，每列是一个 d 维向量。ID 12 就是取第 12 列。真正送进模型的是这些向量，不是 ID。再加上位置信息，模型才知道谁在前、谁在后（现代模型改在 attention 里处理，见「现代模型换了哪些零件」）。
3. **Attention 混合前文**：在「猫」这个位置，attention 回头看「我」「爱」「猫」，依相关程度把它们的信息加权混合。输出仍然是每个位置一个 d 维向量，只是内容已经带有前文的信息。
4. **MLP 加工**：每个位置的向量各自通过同一个小网络，再加工一次。
5. **重复 N 次**：attention 加 MLP 合起来是一个 block，GPT 把 block 叠 N 层（GPT-2 small 是 12 层）。
6. **输出层变成分数**：生成时拿最后一个位置（「猫」）的向量，乘上输出层，得到词汇表里每个 token 一个分数，叫 logits（训练时每个位置都算，见 causal mask 一段）。为了好算，假设词汇表只有三个 token：「咪」2.0、「。」1.0、「狗」0.0。
7. **挑出下一个 token**：softmax 把分数变成概率，约 [0.665, 0.245, 0.090]，再由 decoding 规则挑一个。假设挑到「咪」，就用「我爱猫咪」再跑一次，产生再下一个 token（实际上前面算过的部分会存起来，不用重算，→ [S5 推论与 serving](/zh-cn/stages/s05-inference/)）。

有两个衔接最容易卡住：**ID 只是索引，embedding 才是模型的输入**；**attention 和 MLP 产生的都是向量，只有最后的输出层才把向量变成词汇表上的分数**。

接下来各节依次放大这些步骤：步骤 1 是 tokenization，步骤 2–6 是 Transformer，步骤 7 是 decoding。

### ★ 文字怎么变成 token？

Tokenizer 决定模型的输入单位。切法会直接影响成本，也是很多「模型怪毛病」的来源。

**为什么要 subword。** 以字符为单位，序列太长；以单字为单位，词汇表会大到不实际，而且没看过的字无法表示。现代 LLM 取中间：常见的字符串变成一个 token，罕见的字符串拆成几个小片段。最常用的切法是 BPE（Byte Pair Encoding）。

**BPE 分两个阶段：先学合并规则，再用规则切文字。** 学规则时，从最小的单位开始，反复把「最常相邻出现的一对」合并成新单位。以字符串 `aabaabaac` 为例：

| 步骤 | 最常出现的一对 | 合并成 | 结果 |
|---|---|---|---|
| 0 | | | `a a b a a b a a c` |
| 1 | `aa`（3 次） | `X` | `X b X b X c` |
| 2 | `Xb`（2 次，和 `bX` 平手，取先出现的） | `Y` | `Y Y X c` |

实际训练是合并到指定次数（也就是目标词汇表大小）为止，现代模型通常是数万到二十几万个 token；这个例子就先停在这里。学到的是一串有顺序的规则（`aa→X`、`Xb→Y`）。之后切新文字（encode）时，按同样的顺序套用这些规则，不会重新统计哪一对最常出现。例如 `aabaac`：先套 `aa→X` 得到 `X b X c`，再套 `Xb→Y` 得到 `Y X c`。

**从 byte 开始。** Unicode 有十几万个字符，很多几乎不出现在训练数据里。所以现代 LLM 大多从 UTF-8 的 byte 开始合并：基本单位只有 256 个，任何文字（中文、emoji、代码）都能表示。一个中文字在 UTF-8 通常占 3 个 byte（例如「你」是 `E4 BD A0`）。tokenizer 学合并规则的数据里中文多，「你」就可能被合并成一个 token；不够多，一个字可能要 2–3 个 token。所以同一句话，中文在某些 tokenizer 上 token 数特别多，既贵又占 context；新一代多语 tokenizer 的差距小得多。

Token 不等于字，也不等于词。很多看起来是「模型不够聪明」的问题，其实和切法有关：

- **数不清字母**：「strawberry」可能被切成 2–3 个 token，输入单位不对应单一字母，逐字母计数因此更难。
- **算术不稳**：例如有的 tokenizer 由左往右每 3 位切一块。算 `12345 + 678` 时，前者切成 `123|45`、后者是 `678`，最后一块一个代表两位数、一个代表三位数，位数对不上，对位相加就变难。
- **句尾空白**：空白通常黏在下一个字的前面（「 world」是一个 token），所以 prompt 以空白结尾是训练时很少见的状态，输出可能变差。

<details class="deep">
<summary>准备动手做：实践 BPE 前要知道的事</summary>

- **新 token 的 ID**：上表的 X、Y 实际上是新的 ID。0–255 留给原本的 byte，第一个合并得到 256，接着 257……。
- **Decode**：查一张「ID → bytes」的表。每个新 ID 的 bytes，就是它合并的那两个 ID 的 bytes 接起来；最后把 bytes 依 UTF-8 转回文字。
- **先粗切再合并**：实际的 tokenizer 会先用规则（regex）把文字切成片段，片段会把前面的空白一起带着，例如「 hello」是一块。合并不跨越片段，所以「 hello」和「hello」是不同的 token。
- **特殊 token**：`<|endoftext|>` 这类 token 不经过 BPE，直接对应保留的 ID，用来标示文档结尾、对话角色等（chat template 就靠它们，← [模型速成](/zh-cn/guide/app-first/#chat-template)）。
- **byte fallback**：有些模型（例如 Llama 1/2）不是纯 byte-level，而是遇到没看过的字符才退回 byte。

</details>

### ★ Attention 怎么参考前文？

**为什么不用 RNN。** RNN 一次读一个 token，把读过的内容压进一个固定大小的向量。所有前文都挤在同一个向量里，越远的信息越容易被盖掉；而且第 t 步要等第 t−1 步算完，训练无法并行。

**注意力（self-attention）怎么运作。** 不把前文压成一个向量，而是让每个位置直接回头看所有位置，挑出相关的内容。可以想成查数据：每个 token 的向量 x 乘上三个学出来的矩阵（向量乘矩阵：每个输出数字都是 x 各分量的一组加权总和，权重就是矩阵，← [S1 神经网络基础](/zh-cn/stages/s01-neural-networks/)），得到三个向量：

- **query（q）**：我在找什么样的信息。
- **key（k）**：我这里有什么样的信息，用来被比对。
- **value（v）**：如果你选中我，我提供的内容。

同一个 token 的 q、k、v 由三个不同的矩阵算出，所以数值彼此不同。位置 i 的输出分四步算：q_i 和每个位置的 k_j 做内积（对应位置相乘再相加，例如 [1, 0] · [1, 1] = 1 × 1 + 0 × 1 = 1；← [数学补给](/zh-cn/guide/math-refresher/#内积与-cosine-相似度)），得到相似度分数；除以 √d_k（d_k 是 key 的维度。维度越高，内积越容易很大，除掉之后 softmax 才不会把权重全压在一个位置）；做 softmax 变成权重；用权重对所有 v_j 加权平均。

回到「我爱猫」，算「猫」这个位置（向量取 2 维，数字是示意）。「猫」的 query 是 [1, 0]；三个位置的 key 是「我」[1, 0]、「爱」[0, 1]、「猫」[1, 1]，value 是「我」[1, 0]、「爱」[0, 1]、「猫」[0.5, 0.5]：

| 被看的 token | q · k | ÷ √2 | softmax 权重 |
|---|---|---|---|
| 我 | 1 | 0.707 | 0.401 |
| 爱 | 0 | 0 | 0.198 |
| 猫 | 1 | 0.707 | 0.401 |

输出 = 0.401 × [1, 0] + 0.198 × [0, 1] + 0.401 × [0.5, 0.5] ≈ [0.60, 0.40]。「爱」的 key 和 query 垂直（内积为 0），所以它的内容被拿得最少。这个输出是一个新的向量，会继续往下一层送。产生 q、k、v 的三个矩阵是学出来的：模型在训练中自己决定「什么该和什么比对」。

<details class="deep">
<summary>准备动手做：写成矩阵，以及为什么除以 √d_k</summary>

- **矩阵形式**：把 L 个位置的 q 叠成 L × d_k 的矩阵 Q（K、V 同理）。QKᵀ 是一张 L × L 的分数表，第 i 列第 j 栏是 q_i · k_j；除以 √d_k、每列做 softmax，再乘上 V，每个位置就得到一个输出向量。整个 attention 写成一行：softmax(QKᵀ / √d_k)·V。
- **为什么除以 √d_k**：内积是 d_k 项相加，维度越高，分数的分散程度越大。d_k = 64 时，随机向量（每个分量变异数 1）的内积标准差约 8，softmax 几乎会把全部权重给分数最高的位置，梯度几乎为 0，训练变得很慢。除以 √d_k 把分数拉回标准差约 1。

</details>

**Causal mask：只能看过去。** 语言模型要预测下一个 token，所以每个位置只能看自己和前面的位置。做法是在 softmax 之前把未来位置的分数设成负无限大，权重就变成 0。每一列是「谁在看」，每一栏是「被看的 token」：

| | 我 | 爱 | 猫 |
|---|---|---|---|
| **我** | ✓ | ✗ | ✗ |
| **爱** | ✓ | ✓ | ✗ |
| **猫** | ✓ | ✓ | ✓ |

例如算「爱」这个位置（query 也取 [1, 0]）：只有「我」「爱」参与，分数 1、0，除以 √2 再做 softmax，权重约 [0.670, 0.330]，输出 ≈ [0.67, 0.33]。不加 mask 时「猫」也会分走 0.401，三者是 [0.401, 0.198, 0.401]。

如果拿掉 mask，训练时每个位置都能直接看到答案（下一个 token），loss 降得很漂亮，模型却只学会抄答案；到了生成时未来的 token 还不存在，输出就会乱掉。

有了 mask，训练时就能把长度 L 的序列一次并行算完，得到 L 个位置的预测，相当于同时练习 L 题，例如「我 → 爱」、「我 爱 → 猫」。这让 Transformer 比 RNN 更容易训练。生成时则只用最后一个位置的预测，要逐个 token 产生（→ [S5 推论与 serving](/zh-cn/stages/s05-inference/)）。

**Multi-head。** 一组 q、k、v 只能表达一种「该看谁」的关系，但语言里同时有很多种：代名词指谁、动词的主词是谁。所以把每个 token 的 q、k、v 向量各切成 h 段，各做一次 attention，接回来后再乘一个输出矩阵，把各 head 的结果混合。GPT-2 small 的向量是 768 维，切成 12 个 head，每个 64 维。

**位置信息。** Attention 只看内容相不相关，本身不知道顺序，「狗咬人」和「人咬狗」在它眼中几乎一样。所以要另外加入位置信息：GPT-2 为每个位置学一个向量，加到 token embedding 上；现代模型多半改用 RoPE（见「现代模型换了哪些零件」）。

**组成一个 block。** 对照开头的图，一个 block 有四个零件：

- **Attention**：让 token 之间交换信息。
- **MLP**（也叫 feed-forward）：每个 token 各自加工，先把维度放大 4 倍、经过非线性函数、再缩回来。一般认为模型学到的很多知识存在这里。
- **残差连接**（residual connection）：把输入直接加到子层的输出上（x + f(x)），梯度可以沿这条捷径传回前面的层，几十层才训练得动。
- **Normalization**（例如 LayerNorm 或 RMSNorm）：在每个子层之前把向量的数值尺度拉回稳定范围。

### ★ 怎么挑出下一个 token？

模型只给出下一个 token 的分数，decoding 决定实际选哪个。同一个模型，设置不同，输出可以差很多。

**Greedy**：每次挑概率最高的。稳定，但容易陷入重复（「我觉得很好，我觉得很好……」），而且每步都挑最好的，不代表整句最好。

**Temperature**：依概率随机抽之前，先把 logits 除以 T。用步骤 6 的分数「咪」2.0、「。」1.0、「狗」0.0：

| T | 咪 | 。 | 狗 |
|---|---|---|---|
| 0.5 | 0.867 | 0.117 | 0.016 |
| 1 | 0.665 | 0.245 | 0.090 |
| 2 | 0.506 | 0.307 | 0.186 |

T 小于 1 会让分布更集中，T 大于 1 会让分布更平均、增加变化，T 趋近 0 就等于 greedy。降低 temperature 能让输出更集中、更稳定，但无法保证正确。模型本来就给错答案最高分时，低温只会让它更稳定地答错。

**Top-k**：只在概率最高的 k 个候选里抽。问题是 k 固定：模型很有把握时，k = 50 仍留下 49 个不该选的候选；模型没把握时，k = 5 又太少。例如沿用下面 top-p 例子的概率 [0.5, 0.3, 0.15, 0.05]、k = 2：只留前两个，重新换算成 [0.625, 0.375]。

**Top-p（nucleus sampling）**：由高到低累加概率，加到 p 为止，只在这些候选里抽。例如概率 [0.5, 0.3, 0.15, 0.05]、p = 0.9：前两个加起来 0.8 还不够，加上第三个是 0.95，所以保留前三个，重新换算成总和为 1 的概率 [0.526, 0.316, 0.158]，第四个永远抽不到。候选数会随模型的把握程度自动伸缩，所以通常比 top-k 好用。

**怎么选。** 需要较集中、较稳定输出的任务（数据提取、分类、代码），可以先从低 temperature 或 greedy 开始，正确率另用 eval 确认（→ S8 Evals 方法论）；要多样性的任务（发想、写作）用较高的 temperature 加上 top-p 约 0.9–0.95，挡掉概率极低的胡言乱语。temperature 设成 0 也不保证每次输出完全相同，服务器端的批量处理与浮点运算都可能造成差异（→ [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)）。

这些就是 API 里 `temperature`、`top_p` 参数的意思。部分 API 已不接受它们（见 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/#sampling-参数的限制)），这时改用 prompt 指示，或用 structured output（要求模型照指定的 JSON 格式输出，→ [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)）来控制输出。

<details class="deep">
<summary>深入一点：beam search 与套用顺序</summary>

- **Beam search**：同时保留 b 条最好的候选句子，每步都往下延伸、再留下最好的 b 条。通常比 greedy 找到整体概率更高的句子，适合翻译这类有标准答案的任务；但开放式对话容易变得平淡重复，所以聊天模型很少用。
- **重复惩罚**（repetition / frequency / presence penalty）：对已经出现过的 token 扣分，降低一再重复同一句话的概率。扣太重会让模型连该重复的专有名词都避开，所以通常只设得很轻（例如 repetition_penalty 1.1 左右、frequency／presence penalty 0.1–0.5）。
- **套用顺序**：这些设置可以一起用。本章的必做题依「temperature → top-k → top-p」的顺序套用；实际框架的顺序不一定相同（例如 llama.cpp 默认最后才套 temperature），同样的数字结果可能不一样。

</details>

### ★ 现代模型换了哪些零件？

现代开源模型（Llama、Qwen 等）沿用上面的骨架，只换了几个零件。第一次读只要知道每个零件改了什么、为什么改；看懂这张表，就能读懂大部分新模型的 `config.json`。

| 组件 | 改了什么 | 为了什么 | 在 `config.json` 怎么看出来 |
|---|---|---|---|
| RoPE | 不在 embedding 加位置向量，改成在 attention 里依位置旋转 q、k | 表达相对位置 | `rope_theta` |
| Pre-norm、RMSNorm | 原始 Transformer 把 Norm 放在相加之后，现代模型（和上图）改放在子层之前，并改用更简单的计算方式 | pre-norm 让训练更稳定；RMSNorm 计算更简单 | `rms_norm_eps`（看得出用 RMSNorm；pre-norm 从 config 看不出来） |
| SwiGLU | MLP 多一个「闸门」矩阵 | 效果较好 | 通常 `hidden_act` 是 `silu`，并有 `intermediate_size` |
| GQA / MLA | 生成时每个 token 的 k、v 会存起来重复用，叫 KV cache；GQA 让多个 head 共用一组 k、v，MLA 把 k、v 压缩 | 减少 KV cache 的内存 | GQA：`num_key_value_heads` 小于 `num_attention_heads`；MLA：有 `kv_lora_rank` |
| MoE | 把 MLP 换成很多个并行的小 MLP（专家），每个 token 只挑其中几个来算 | 增加容量，同时控制计算量 | 专家数（各家名称不同，例如 `num_experts`、`num_local_experts`）与 `num_experts_per_tok` |

MoE 有两种参数量。**总参数**是全部专家的参数，**激活参数**是每个 token 实际用到的部分。计算量取决于激活参数，所以可以像小模型一样省计算；内存却要放得下全部专家，需求仍取决于总参数。

<details class="deep">
<summary>深入一点：各组件怎么运作</summary>

**Pre-norm。** 原始 Transformer 把 normalization 放在 residual 相加之后：norm(x + f(x))。现代模型改放在子层之前：x + f(norm(x))。这样 residual 这条捷径上没有任何运算，梯度能直通最前面，深层模型训练稳定得多。

**RMSNorm。** LayerNorm 会减掉平均、除以标准差，再缩放和平移。RMSNorm 只除以均方根 √(mean(x²)) 再缩放，更简单，效果相当。

**SwiGLU。** 标准 MLP 有两个矩阵：放大 → 非线性 → 缩小。SwiGLU 让输入分别乘上两个矩阵，一个经过 SiLU（形状类似 ReLU 的平滑函数），再和另一个逐元素相乘，决定哪些维度要通过，最后缩回原维度。因为多了一个矩阵，原始做法把中间层从 4d 缩到约 (8/3)d，让总参数量和标准 MLP 相当（实际模型常再调大）。

**RoPE。** 把 q、k 每两个维度看成平面上的一个点，各自转「位置 × 旋转速度」的角度。两个点都转过之后再做内积，位置的影响只剩下两者的角度差，也就是两个 token **相隔几格**，而不是它们在第几格。不同维度用不同的旋转速度，转得快的对近距离敏感，转得慢的能分辨远距离；`rope_theta` 控制这组速度。

**GQA 与 MLA。** 因为 causal mask，前面 token 的 k、v 不受后来的 token 影响，生成时算一次就能存起来一直用，这叫 KV cache（→ [S5 推论与 serving](/zh-cn/stages/s05-inference/)）。它的大小和 KV head 的数量成正比。GQA（grouped-query attention）让多个 query head 共用同一组 KV head，例如 32 个 query head 配 8 个 KV head，KV cache 就只剩 1/4。MLA（multi-head latent attention，DeepSeek 提出）不存完整的 k 和 v，只存一个压缩过的小向量，计算时再还原，能省得更多。

**MoE。** 把多数 block 里的 MLP 换成很多个并行的 MLP，叫「专家」，再加一个 router：每个 token 进来，router 挑出最合适的几个专家（例如 64 个里挑 8 个），只用它们计算。训练时要额外让 token 平均分给各专家，否则少数专家被抢着用，其他的学不到东西。

</details>

### ★ 模型要多少算力与内存？

参数量、计算量、内存都能用几个简单公式心算出来。

**参数量。** 标准 GPT 的每个 block 主要是矩阵（d 是向量维度）：attention 的 q、k、v、输出四个 d × d 矩阵（4d²），MLP 的 d → 4d 和 4d → d 两个矩阵（8d²），合计约 12d²。再加上 embedding 表的 V·d（V 是词汇表大小）。以 GPT-2 small 为例（d = 768、12 个 block、V = 50,257）：12 × 768² × 12 ≈ 8,493 万，加上 50,257 × 768 ≈ 3,860 万，约 1.235 亿；再加上位置 embedding、bias 等小项，就是官方的 124M。

**计算量。** 每个参数处理一个 token 时大约做一次乘法和一次加法，所以前向约 2N FLOPs（N 是参数量；FLOPs 是浮点运算次数，一次乘法或加法算一次）。训练还要反向传播，约是前向的两倍，所以每个 token 约 6N，总计约 6·N·D（D 是训练 token 数）。例如 10 亿参数训练 200 亿 token：6 × 10⁹ × 2 × 10¹⁰ = 1.2 × 10²⁰ FLOPs。下一章的 scaling law 会用到这个公式（→ [S3 Pretraining 与 scaling](/zh-cn/stages/s03-pretraining/)）。

**内存。** 权重占的内存 = 参数量 × 每个参数的 byte 数。

| 格式 | 每个参数 | 70 亿参数的权重 | 用途 |
|---|---|---|---|
| fp32 | 4 byte | 约 28 GB | 传统训练、optimizer 状态 |
| bf16 / fp16 | 2 byte | 约 14 GB | 现代训练与推论的默认 |
| int8 / fp8 | 1 byte | 约 7 GB | 量化推论；fp8 也用在部分新式训练 |
| int4 | 0.5 byte | 约 3.5 GB（加上缩放系数会再多一点） | 本地跑模型常见 |

用更少的 bit 存权重叫量化（quantization），以一点质量换内存与速度，细节在 [S5 推论与 serving](/zh-cn/stages/s05-inference/)。加载权重所需的内存，只是训练需求的一部分。训练还要存梯度与 optimizer 状态，内存需求是推论的好几倍，详见下方展开说明。

<details class="deep">
<summary>准备动手做：精确计算参数，以及训练要多少内存</summary>

- **现代模型的参数**：很多模型（包括 GPT-2）让输出层和 token embedding 共用同一个矩阵，叫 weight tying。SwiGLU 的 MLP 是三个 d × `intermediate_size` 的矩阵；GQA 的 k、v 矩阵比 d × d 小；没有 weight tying 的话，输出层要再算一次 V·d。逐项列出每个矩阵的形状，就能算准到个位数（模型项目 M2 tiny GPT 的验收要求；[代号说明](/zh-cn/guide/how-to-use/#代号怎么读)）。
- **计算量的例外**：2N 忽略了 attention 分数本身的计算，context 很长时要另外加。
- **bf16 vs fp16**：两者都是 16 bit。bf16 能表示的范围和 fp32 一样大、精度较低；fp16 精度较高、范围小，训练时数值容易超出范围（太大溢出、太小变成 0）。所以现代训练多半用 bf16。
- **训练的内存**：用 Adam 做混合精度训练时，每个参数要存 bf16 权重（2 byte）、bf16 梯度（2）、fp32 权重主副本（4）、Adam 的一阶与二阶动差（moment，各 4），约 16 byte。70 亿参数就要约 112 GB，还没算 activation（前向时每层的中间结果，反向要用）。
- **量化为什么也会加速**：一次只服务少量请求时，推论的瓶颈是「从内存读权重」，权重变小就读得快。

</details>

<section class="deep-section">

### ○ 怎么处理很长的输入？

Attention 的成本随序列长度的平方成长，模型也只在训练见过的长度内表现稳定。一类解法是延长 RoPE 能处理的位置范围（RoPE scaling、YaRN）；另一类是换掉 attention（linear attention、Mamba 等），成本降成线性，代价是不能精确回头查找任意位置。目前主流是 Transformer 加延长技巧，也有模型两者混用。

</section>

<section class="deep-section">

### ○ 图片怎么进入语言模型？

多模态模型的做法：ViT 把图片切成小方块（patch），每块当一个 token；CLIP 用大量图文配对，把图片和文字放进同一个向量空间；LLaVA 这类模型把视觉 encoder 的输出经过小转接层，接进 LLM 当输入 token。S10 工具与 MCP 讲的 computer use 需要这个背景。

</section>

<section class="deep-section">

### ○ 怎么看懂模型内部？

Interpretability 研究模型内部在算什么。常见工具：看 attention 权重，观察每个 head 在看哪里；probing，训练小分类器检查某层向量是否带有某种信息；sparse autoencoder，把向量拆成大量可解释的特征。

</section>

## 实践

理解路线（不写程序）：做完「先试一下」就可以跳到自我检查。

### 先试一下（约 10 分钟）

1. 沿用讲义的分数「咪」2.0、「。」1.0、「狗」0.0。temperature 从 1 改成 0.5，先不算数字，预测三个概率各往哪个方向变。

   <details class="hint">
   <summary>对照答案</summary>

   「咪」上升（0.665 → 0.867），「。」和「狗」下降。除以小于 1 的 T 会把分数差距放大，softmax 后分布更集中在最高分。

   </details>

2. 概率 [0.4, 0.3, 0.2, 0.1]、top-p 的 p = 0.6，保留哪几个？重新换算后的概率是多少？

   <details class="hint">
   <summary>对照答案</summary>

   保留前两个：0.4 还不到 0.6，加上 0.3 是 0.7 才超过。换算成 0.4 ÷ 0.7 ≈ 0.571、0.3 ÷ 0.7 ≈ 0.429。

   </details>

### 必做：从零写 BPE 与 sampling

**目标**：亲手实践 tokenizer 与 decoding 这两个「模型外面、但决定你看到什么」的组件。

**步骤**
1. 实践 byte-level BPE 的训练：输入一段文字与 merge 次数，输出 merge 规则。从 UTF-8 byte 开始，所以任何文字都能处理。
2. 实践 `encode`（套用 merge 规则）与 `decode`（转回 byte 再转回文字）。
3. 用 [tiny Shakespeare](https://raw.githubusercontent.com/karpathy/char-rnn/master/data/tinyshakespeare/input.txt)（约 1.1 MB 的英文纯文字，M2 tiny GPT 也会用到）训练，merge 次数分别取 0、64、256、1024，记录压缩率（UTF-8 byte 数 ÷ token 数）。先用前 100 KB 确认能跑，再换成全文；最直接的写法在全文上跑 1024 次 merge 可能要几分钟以上。
4. 把同一段意思的中文与英文各 encode 一次，比较 token 数。
5. 实践 `sample(logits, temperature, top_k, top_p)`：输入一组 logits，返回抽到的 index。
6. 拿一组固定的 logits（例如长度 10），每种设置各抽 10,000 次，统计每个 index 的出现频率，和理论概率比较。
7. 准备 100 个测试字符串：自己写 20 个边界案例（空字符串、单一中文字、emoji、全角标点、连续空白、`\n` 与 `\r\n`、混合中英文等），再从 tiny Shakespeare 随机取 80 段长度 20–200 字符的片段。

**验收**
- 步骤 7 的 100 个测试字符串（含中文、emoji、空白、换行）`decode(encode(s)) === s` 全部成立。
- 在 tiny Shakespeare 全文上量，压缩率随 merge 次数严格上升，附上四个数字。
- temperature → 0（例如 1e-6）与 top_k = 1 时，10,000 次全部抽到 argmax。
- temperature = 1、不设 top-k / top-p 时，每个 index 的实际频率和 softmax 概率相差不超过 2 个百分点。
- top_p = 0.9 时，落在 nucleus 外的 index 出现 0 次。

**提示**
- TypeScript：`TextEncoder` / `TextDecoder` 处理 UTF-8；用 `Map<string, number>` 计数 pair。
- Python：`str.encode("utf-8")`、`collections.Counter`；可以拿 `tiktoken` 的结果对照，但不要直接用它。
- 计算 softmax 前先把每个 logit 减去最大值，否则 temperature 很小（例如 1e-6）时 exp 会溢出。
- 卡住时：
  - 重读：[BPE](#-文字怎么变成-token)、[decoding](#-怎么挑出下一个-token)
  - 延伸：「Let's build the GPT Tokenizer」视频前半段、rasbt 第 5 章 decoding strategies 小节

<section class="deep-section">

### 进阶：模型项目 M2：tiny GPT，升级成 Llama 组件

**目标**：从零训练一个小 GPT，换上自己的 tokenizer，再逐一换成现代组件，并准确算出它的大小。

**步骤**
1. 依讲义的架构写一个字符级 GPT（想跟着写可以看延伸阅读的「Let's build GPT」视频），在 tiny Shakespeare 上训练。
2. 换成必做题的 BPE tokenizer（词汇表大小约 512–1024）重新训练。因为 token 不同，loss 不能直接比，改用 bits-per-character（每 token 的 loss × token 数 ÷ 字符数 ÷ ln 2）比较。
3. 逐一换上 RMSNorm、RoPE、SwiGLU、GQA，每换一个都在相同步数下记录 val loss。
4. 手算模型的参数量（逐层列出），和程序中所有参数的 `numel()` 总和比较。
5. 估算每个 token 的前向 FLOPs 与 bf16 权重大小。
6. 用 temperature 0.5 / 1.0 / 1.5 与 top_p 0.9 各生成一段文字，描述差异。

**参考设置**（固定下来，val loss 才能互相比较）
- 数据：tiny Shakespeare 全文，前 90% 字符当训练集、后 10% 当验证集，不打乱（和 nanoGPT 的 `prepare.py` 相同）。
- 字符级模型：4 层、4 个 head、向量 128 维、context 64 个字符、dropout 0，batch 12，学习率 1e-3，训练 3000 步以上。
- 评估：从验证集随机取 200 个 batch，算平均 loss（`eval_iters` = 200），以训练结束时的值判定。
- 这就是 nanoGPT README 的 CPU 指令，只把 `eval_iters` 从 20 调回 200、步数加长。换组件时其他设置都不动。

**验收**
- 字符级版本的 val loss ≤ 1.9（nanoGPT README 的 CPU 小设置约 1.88，单张 A100 设置约 1.47，可当参考；用 CPU 小设置时，建议训练 3000 步以上，并把 `eval_iters` 调回 200 再判定，否则评估杂讯就足以让结果在 1.9 上下跳动）。
- 字符级与 BPE 版本的 bits-per-character 并列在表中。
- 每换一个组件都有一列 val loss 记录。
- 手算参数量与程序统计完全一致（差 0）。
- 四种 sampling 设置的输出并列，各附一句解释。

**提示**
- Python：PyTorch；Apple MPS 或 CPU 即可，小模型一次训练约十几分钟。可以参考 [karpathy/nanoGPT](https://github.com/karpathy/nanoGPT) 的设置，但自己写模型本体。
- 环境与算力说明见[模型项目总览](/zh-cn/projects/model-thread/)。
- 卡住时：
  - 重读：[现代组件](#-现代模型换了哪些零件)、[resource accounting](#-模型要多少算力与内存)
  - 延伸：rasbt 第 4 章与第 5 章 bonus 的 Llama / Qwen 从零实践

</section>

## 自我检查

1. 不看讲义，画出从文字到下一个 token 的流程，标出哪里是 ID、哪里是向量、哪里是分数。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：ID 只出现在 tokenizer 和查表之间；embedding 之后到最后一层都是向量；只有输出层之后才是词汇表上的分数。**常见错法**：以为 attention 直接输出 token 概率。**回读**：[一个例子走完全程](#-一个例子走完全程)

   </details>

2. 给定一个位置的 q，以及三个位置的 k、v（自己编 2 维的数字），手算这个位置的 attention 输出。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：四步依次是内积、除以 √d_k、softmax、对 v 加权平均；权重加起来要等于 1。**常见错法**：拿权重去乘 k 而不是 v。**回读**：[Attention 怎么参考前文？](#-attention-怎么参考前文)

   </details>

3. 为什么语言模型需要 causal mask？拿掉它，训练和生成各会发生什么事？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：训练时能偷看答案，loss 很低却只学会抄；生成时未来 token 不存在，输出会乱掉。**常见错法**：只说「会看到未来」，没分开讲训练与生成。**回读**：[Attention 怎么参考前文？](#-attention-怎么参考前文) 的 causal mask 一段

   </details>

4. 为什么 LLM 常数错「strawberry 里有几个 r」？这和模型「聪不聪明」有关吗？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：模型看到的是 2–3 个 token，不是逐个字母，主因在输入单位。**常见错法**：只归因于模型不够聪明。**回读**：[文字怎么变成 token？](#-文字怎么变成-token)

   </details>

5. 一个 80 亿参数的模型，用 bf16 加载权重大约需要多少内存？用 int4 呢？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：参数量 × 每个参数的 byte 数，bf16 约 16 GB，int4 约 4 GB（加上缩放系数再多一点）。**常见错法**：把这个数字当成训练所需内存。**回读**：[模型要多少算力与内存？](#-模型要多少算力与内存)

   </details>

6. MoE 模型标示「总参数 1T、激活参数 32B」，推论时的计算量和内存需求分别比较接近哪一个数字？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：计算量看激活参数（32B），内存看总参数（1T），因为全部专家都要放在内存里。**常见错法**：以为只要放得下 32B 参数的内存就能跑。**回读**：[现代模型换了哪些零件？](#-现代模型换了哪些零件)

   </details>

7. 情境题：你要用 LLM 从发票提取字段，另一个功能是帮用户发想行销文案。两者的 temperature 你会怎么设？为什么？如果你用的 API 模型不接受 temperature，你会改用什么方法达到类似的效果？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：提取用低 temperature 求稳定、正确率另用 eval 确认；发想用较高 temperature 加 top-p。不接受参数时改用 prompt 指示或 structured output。**常见错法**：以为低温就保证正确。**回读**：[怎么挑出下一个 token？](#-怎么挑出下一个-token)

   </details>

<section class="deep-section">

## 延伸阅读

讲义已经涵盖这一章需要的内容。下面的数据适合想看得更深、或想跟着别人一行一行写程序的人，都不是必读。

### 跟着写程序

- [karpathy/nn-zero-to-hero](https://github.com/karpathy/nn-zero-to-hero) — 「Let's build GPT」与「Let's build the GPT Tokenizer」两支视频，从零写出 attention、GPT 与 BPE。可搭配 M2 tiny GPT；跟着写需要 Python 与基本 PyTorch。
- [rasbt/LLMs-from-scratch](https://github.com/rasbt/LLMs-from-scratch) — 第 2–4 章（文字数据与 tokenization、attention、GPT 模型）有逐步的代码与图解；第 4 章 bonus 有 KV cache、GQA、MLA、MoE 的从零实践。
- [CMU 11-711 Advanced NLP](https://cmu-l3.github.io/anlp-spring2026/) — 2026 春季第 1 份作业「Build Your Own LLaMa」可对照 M2 tiny GPT 的架构实践。这是研究所课程作业，需 Python、PyTorch 与模型训练基础；不是读完 S2 就必须完成的练习。

### 原始论文与综述

- [Vaswani et al. 2017, Attention Is All You Need](https://arxiv.org/abs/1706.03762) — Transformer 的原始论文。可先对照第 3 节的架构与 Figure 1；原文是 encoder–decoder，和本章的 decoder-only GPT 不完全相同。读公式需要矩阵与概率基础，训练细节可等 S3 再回来看。
- [Welleck et al. 2024, From Decoding to Meta-Generation](https://arxiv.org/abs/2406.16838) — decoding 方法的完整综述；这一章对应 token-level 的部分，其余留到 S4 Post-training 与 reasoning、S5 推论与 serving。

### 课程与概览

- [Stanford CS224N](https://web.stanford.edu/class/cs224n/) — Transformer 与 attention 的讲次。
- [Kaggle: Foundational Large Language Models & Text Generation](https://www.kaggle.com/whitepaper-foundational-llm-and-text-generation)（2025-02）— 架构与 decoding 的概览。
- [Hugging Face LLM Course](https://huggingface.co/learn/llm-course) — tokenizer 与 Transformers 函数库的实用章节。

### 中文资源

- [台大 李宏毅 机器学习 2025 春](https://speech.ee.ntu.edu.tw/~hylee/ml/2025-spring.php) — 繁中；模型架构相关讲次。
- [清大 高宏宇 NLP 2026](https://github.com/IKMLab/NTHU_Natural_Language_Processing) — 繁中 / 英文双语幻灯片与视频。
- [datawhalechina/diy-llm](https://github.com/datawhalechina/diy-llm) — 简中；第 2 章（分词器）、第 3 章（资源核算）、第 4 章（RoPE、RMSNorm、SwiGLU）、第 5 章（MoE）。
- [datawhalechina/happy-llm](https://github.com/datawhalechina/happy-llm) — 简中；第 2 章（Transformer 架构）、第 5 章（动手实践 LLaMA2 与 tokenizer）。
- [datawhalechina/tiny-universe](https://github.com/datawhalechina/tiny-universe) — 简中；TinyTransformer 是很短的参考实践。


</section>