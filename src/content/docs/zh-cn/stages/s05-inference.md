---
# Generated from src/content/docs/stages/s05-inference.md by scripts/zh-cn.mjs. Do not edit.
title: S5 推论与 serving
head:
  - tag: title
    content: LLM 推论加速：KV cache 与 serving（S5）｜Token2Agent
description: LLM 推论为什么慢、怎么加速：prefill 与 decode、KV cache、GPU 带宽瓶颈、batching 与 serving 系统，估算内存与速度上限，并测量 TTFT、TPOT 等延迟指标。
sidebar:
  order: 5
  label: S5 推论与 serving
---

:::note[这一章]
**前置**：[S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)、[S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)（选读）；只想要成本与延迟的直觉，读过 [模型速成](/zh-cn/guide/app-first/)就能读主线

**衔接**：→ [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)；prompt caching → [S11 Context engineering](/zh-cn/stages/s11-context-engineering/)；constrained decoding → [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)；自架与 API 的比较 → [S18 部署与架构](/zh-cn/stages/s18-deployment/)
:::

:::tip[理解路线重点]
- 模型读输入是一次整段读，写回答却要一个字一个字写，所以输出又慢又贵。
- 生成文字的速度多半卡在从内存搬模型的速度，而不是运算能力。
- 把很多人的请求一起处理能省钱，但每个人等字出来会稍微慢一点。
:::

## 在做什么

Reasoning model（← [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)）会多花很多 token 思考，这一章说明这些 token 的成本与延迟从哪里来，以及怎么加速、省钱。生成文字时，瓶颈多半在把权重从内存搬出来的速度。理解这件事，就能解释为什么 API 输出比输入贵、长 prompt 要等比较久才出现第一个字，以及 serving 系统为什么把多个用户的请求一起处理。

## 学完能

- 能用示例数字说明一个请求的时间花在 prefill 还是 decode，以及 KV cache、batching 各解决什么问题。（讲义与自我检查）
- 解释为什么 API 的输出 token 比输入 token 贵、为什么长 prompt 的第一个字出来得比较慢。（必做）
- 给定模型与硬件，估算权重与 KV cache 需要多少内存、decode 速度的理论上限。（必做）
- 区分哪些加速方法会改变输出、哪些不会，并说出各自的代价。（进阶）
- 写出一个最小的推论服务器，并测量 TTFT、TPOT 与吞吐量。（进阶；必做只量 TTFT 与 TPOT）

## 讲义

模型处理请求分成两段。先一次读完整段输入，叫 **prefill**，再逐个 token 产生回答，叫 **decode**。两段的瓶颈不同，对成本与延迟的影响也不同。下面先走完一个请求，再说明各段的计算方式。

### ★ 一个例子走完全程

整章沿用同一组虚构的模型与 GPU，并用整数方便计算。真实模型和硬件的数值不同，计算方式则相同。

| | 设置 |
|---|---|
| 模型「示例 8B」 | 80 亿个参数，用 bf16 存（每个参数 2 byte） |
| GPU | 显示内存 48 GB；内存带宽 1,000 GB/s（每秒能从内存搬出 1,000 GB）；算力 100 TFLOPS（每秒 100 兆次浮点运算） |
| 请求 | 输入 2,000 个 token（系统提示词、对话历史、问题），模型回答 500 个 token |

依时间顺序：

1. **加载**：权重是 80 亿 × 2 byte = 16 GB，放进显示内存后还剩 32 GB。
2. **Prefill**：2,000 个输入 token 一起算。处理一个 token，每个参数大约做 2 次运算（一次乘法、一次加法，← [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)），所以总共 2 × 80 亿 × 2,000 = 32 兆次运算。GPU 每秒 100 兆次，约 0.32 秒。
3. **第一个 token 出现**：用户等了约 0.32 秒（还没算排队），这段时间叫 TTFT。
4. **Decode**：之后每产生一个 token，都要把 16 GB 的权重从内存读一遍：16 GB ÷ 1,000 GB/s = 16 毫秒。500 个 token 就是 500 × 16 毫秒 = 8 秒。
5. **算总账**：读 2,000 个 token 花 0.32 秒，平均每个 0.16 毫秒；写 500 个 token 花 8 秒，每个 16 毫秒。输出 token 比输入 token 慢 100 倍。

<figure>
<svg viewBox="0 0 640 150" width="640" style="max-width:100%;height:auto;display:block;margin:0 auto" role="img" aria-label="示例请求的时间轴：prefill 一次处理 2,000 个输入 token，约 0.32 秒，等于 TTFT；之后 decode 每 16 毫秒产生一个 token，这个间隔是 TPOT" font-size="13" fill="currentColor">
<defs><marker id="s5-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
<g fill="none" stroke="currentColor" stroke-width="1.5">
<rect x="20" y="40" width="320" height="34" rx="4"/>
<rect x="344" y="40" width="13" height="34" rx="2"/><rect x="360" y="40" width="13" height="34" rx="2"/><rect x="376" y="40" width="13" height="34" rx="2"/><rect x="392" y="40" width="13" height="34" rx="2"/><rect x="408" y="40" width="13" height="34" rx="2"/><rect x="424" y="40" width="13" height="34" rx="2"/><rect x="440" y="40" width="13" height="34" rx="2"/><rect x="456" y="40" width="13" height="34" rx="2"/><rect x="472" y="40" width="13" height="34" rx="2"/><rect x="488" y="40" width="13" height="34" rx="2"/><rect x="504" y="40" width="13" height="34" rx="2"/><rect x="520" y="40" width="13" height="34" rx="2"/><rect x="536" y="40" width="13" height="34" rx="2"/><rect x="552" y="40" width="13" height="34" rx="2"/><rect x="568" y="40" width="13" height="34" rx="2"/>
<path d="M20,84 V92 H340 V84 M344,84 V92 H357 V84"/>
<path d="M20,130 H625" marker-end="url(#s5-arrow)"/>
</g>
<g stroke="none">
<text x="180" y="62" text-anchor="middle">prefill：2,000 个输入 token 一起算</text>
<text x="462" y="30" text-anchor="middle">decode：一次产生 1 个 token</text>
<text x="604" y="62" text-anchor="middle">…</text>
<text x="180" y="110" text-anchor="middle">TTFT ≈ 0.32 秒</text>
<text x="344" y="110">TPOT ≈ 16 毫秒</text>
<text x="625" y="146" text-anchor="end" font-size="12" opacity="0.8">时间</text>
</g>
</svg>
<figcaption>依时间比例画：prefill 的 0.32 秒刚好等于 20 个 decode 步骤。500 个输出 token 要走 500 步、约 8 秒，图只画了开头。</figcaption>
</figure>

这 100 倍的差距，就是 API 价目表上输出单价比输入贵好几倍的根源。真实价差没有 100 倍，因为 serving 系统会把很多人的请求一起 decode，分摊成本（见[怎么同时服务很多人？](#-怎么同时服务很多人)）。也看得出 reasoning model 为什么慢：思考 5,000 个 token，光 decode 就是 5,000 × 16 毫秒 = 80 秒。

上面的时间都是理论下限，实际会更慢，详见[延迟和吞吐量怎么量？](#-延迟和吞吐量怎么量)。先看 decode 的限制。GPU 每秒能算 100 兆次，为什么产生一个 token 还要 16 毫秒？

### ★ GPU 的速度卡在哪？

GPU 有两个上限：算得多快（算力），和数据搬得多快（内存带宽）。哪一个先碰到，就决定了速度。

**内存分两层。** 权重和 KV cache 放在显示内存（HBM，也就是常说的 VRAM），容量大，但搬到运算单元要时间。运算单元旁边还有很小、很快的芯片内内存（SRAM），只放得下正在算的一小块数据。每次计算，数据都要从 HBM 搬到 SRAM 才能算。

**Arithmetic intensity：每搬 1 byte 做几次运算。** 示例 GPU 每秒能算 100 兆次、能搬 1,000 GB，两者相除是 100：每搬 1 byte 至少要做 100 次运算，算力才不会闲着。做得比这少，运算单元一直在等数据，叫 **memory-bound**（受带宽限制）；做得比这多，才是 **compute-bound**（受算力限制）。现代数据中心 GPU 大约要每个 byte 做数百次运算才会吃满算力。

**套到 LLM 上。** bf16 的每个参数占 2 byte，处理一个 token 对它做 2 次运算，所以每读一次权重只处理 1 个 token 的话，intensity 是 1。读一次权重同时处理 n 个 token，intensity 就是 n。也就是说，**intensity 约等于一次权重读取被多少个 token 共用**。

| 阶段 | 一次权重读取处理几个 token | intensity | 示例 GPU 上的状态 |
|---|---|---|---|
| Prefill（2,000 个输入 token） | 2,000 | 约 2,000 | 远超过 100，compute-bound |
| Decode（单一请求） | 1 | 约 1 | 远低于 100，memory-bound |

Decode 只做了算力上限的约 1/100，其余时间都在等权重搬过来。这就是 16 毫秒的来源：速度由「权重大小 ÷ 带宽」决定，和算力几乎无关。

单一请求的 decode 速度主要看内存带宽。两张 GPU 算力差两倍，但带宽相同，单人聊天的生成速度几乎一样。挑本地跑模型的机器时，也要先比较内存带宽。

<details class="deep">
<summary>深入一点：roofline 公式与这个估算忽略了什么</summary>

- **Roofline**：把两个上限画在同一张图上，横轴是 intensity，纵轴是实际能达到的运算速度。intensity 低时，速度随 intensity 等比例上升（带宽那条斜线）；过了转折点（示例 GPU 是 100）就碰到天花板（算力那条水平线）。Decode 落在斜线的最底端。
- **Roofline 公式**：可达到的运算速度 = min（峰值算力，带宽 × intensity）。转折点的 intensity = 峰值算力 ÷ 带宽。
- **忽略的部分**：上面只算了权重。decode 每一步还要读这个请求的 KV cache（下一节），以及写入少量中间结果；prefill 还有 attention 分数本身的计算，输入很长时这部分随长度的平方成长。
- **规格不等于实际**：官方带宽与算力是峰值，实际的程序通常达不到；量化格式还要多花一点时间把数值还原（dequantize）。
- **读官方规格时注意**：算力常以稀疏运算（sparsity）或较低精度标示，数字会比 bf16 的密集运算大好几倍。

</details>

### ★ KV cache 存什么、占多少？

KV cache 把前文算过的中间结果存起来，让 decode 每一步只需要处理新的 token。代价是内存：长对话的 KV cache 可能比模型权重还大。

**为什么需要。** 没有缓存的话，写第 501 个 token 时，要把前面 2,500 个 token 全部重算一次；写第 502 个再重算 2,501 个。工作量随长度越滚越大。但因为 causal mask（← [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)），前面 token 的 key 和 value 不会被后来的 token 改变，算一次就能一直用。

**存了什么。** Attention 分成好几个 head，每一层、每个 head 都要为每个 token 存一个 key 向量和一个 value 向量，每个向量的长度是 head 维度。很多现代模型用 GQA，让多个 query head 共用同一组 key、value，所以要存的组数是 **KV head 数**，在 `config.json` 里叫 `num_key_value_heads`。合起来：

> 每个 token 的 KV cache = 2（key 和 value）× 层数 × KV head 数 × head 维度 × 每个数值的 byte 数

**用示例 8B 算一次。** 假设它有 32 层、8 个 KV head、head 维度 128，KV cache 也用 bf16（2 byte）：

- 每个 token：2 × 32 × 8 × 128 × 2 = 131,072 byte（128 KiB，约 0.13 MB）。
- 示例请求（2,000 输入 + 500 输出 = 2,500 个 token）：2,500 × 131,072 ≈ 3.3 亿 byte，约 0.33 GB。
- 一段 32K（32,768 个）token 的长对话：32,768 × 131,072 ≈ 4.3 GB。

加载权重后剩 32 GB。只看 KV cache 的话，大约能同时放 97 个示例请求，或 7 段 32K 的长对话。如果这个模型没用 GQA、每层有 32 个 KV head，KV cache 变成 4 倍，一段 32K 对话就要约 17 GB，32 GB 只放得下 1 段。这就是 S2 Transformer 与 decoding 讲的 GQA、MLA 要缩小 KV cache 的原因。

**Decode 也要读 KV cache。** 每产生一个 token，attention 都要回头看所有前文，所以除了权重，还要把这个请求的整份 KV cache 读一遍。对话越长，每一步要读的越多，TPOT 会慢慢变长；但权重通常仍是大头，所以变化比 TTFT 小得多。

KV cache 不是把「回答」缓存起来，它只存这一个请求自己前文的中间结果，请求结束就释放；两个用户问一模一样的问题，模型仍然各算各的（除非开头完全相同，用上 prefix caching，见[后面](#-prompt-caching-怎么运作)）。另外，权重放得进显示内存也不代表跑得动长 context，还要留空间给 KV cache。

<details class="deep">
<summary>准备动手做：从 config.json 估算参数量与 KV cache</summary>

**单位**：KiB = 1,024 byte、GiB = 1,024³ byte；GB = 10⁹ byte。计算器最好输出 byte 数，再另外换算，免得混用。

**KV cache 要读的字段**：`num_hidden_layers`（层数）、`num_key_value_heads`、`head_dim`（没有这个字段时，通常是 `hidden_size` ÷ `num_attention_heads`）、`torch_dtype` 或你指定的数值格式。

**参数量**：Llama / Qwen 风格的模型，逐项加总每个矩阵的大小（d = `hidden_size`，h = `num_attention_heads`，h_kv = `num_key_value_heads`，d_h = head 维度，m = `intermediate_size`，V = `vocab_size`，L = 层数）：

| 部分 | 每层的参数 |
|---|---|
| Attention 的 q、输出矩阵 | d × (h·d_h)，各一个 |
| Attention 的 k、v 矩阵 | d × (h_kv·d_h)，各一个 |
| SwiGLU MLP | 3 × d × m |
| 两个 RMSNorm | 2 × d（很小） |

再加上 embedding 表 V × d、最后一层 norm，以及输出层：`tie_word_embeddings` 为 `true` 时输出层和 embedding 共用同一个矩阵，只算一次；为 `false` 才再加一次 V × d。有些模型还有其他很小的 norm 参数，对「约几亿」的估算影响不大。

**用一个虚构的 config 验算**：d = 4,096、h = 32、h_kv = 8、d_h = 128、m = 14,336、V = 128,000、L = 32、不共用 embedding。

- 每层 attention：2 × 4,096 × 4,096 + 2 × 4,096 × 1,024 = 41,943,040
- 每层 MLP：3 × 4,096 × 14,336 = 176,160,768
- 每层 norm：8,192；每层合计 218,112,000，32 层共 6,979,584,000
- embedding 与输出层：2 × 128,000 × 4,096 = 1,048,576,000；最后一层 norm 4,096
- 总计 8,028,164,096，约 80 亿，就是示例 8B 的大小。

**陷阱**：有些 checkpoint 即使 config 写 `tie_word_embeddings: true`，文件里仍另存了一份输出层（lm_head），例如 Qwen3-0.6B。所以不要用文件大小反推参数量。

**MLA**：DeepSeek 这类用 MLA 的模型存的是压缩过的向量，上面的 KV 公式不适用，要看 `kv_lora_rank` 等字段另外算。

</details>

### ★ 怎么同时服务很多人？

让多个请求共用一次权重读取，可以降低 decode 的成本。但请求长短不一，KV cache 也容易浪费内存，serving 系统需要处理这两个问题。

**Batching 怎么省。** 32 个请求一起 decode，每一步权重只读一次（16 GB），再加上 32 份各自的 KV cache。假设每份平均 0.33 GB：

- 每一步要读 16 + 32 × 0.33 ≈ 26.6 GB，约 26.6 毫秒，一次产生 32 个 token。
- 吞吐量从单一请求的每秒 62.5 个 token，变成每秒约 1,200 个，每个输出 token 的成本降到约 1/19。
- 代价：每个人的 TPOT 从 16 毫秒变成 26.6 毫秒。

能加到多大有两个限制：KV cache 塞满内存（上一节算过，示例请求大约 97 个），或者每步处理的 token 数多到变成 compute-bound（示例 GPU 约 100 个）。

**Static vs continuous batching。** 最简单的做法是凑满一批、一起跑到结束，叫 static batching。问题是长度不一：4 个请求分别要输出 50、100、200、500 个 token，整批要跑 500 步，前三个早就结束的位置只能空转，实际只用了 (50 + 100 + 200 + 500) ÷ (4 × 500) = 42.5% 的位置。**Continuous batching**（Orca 提出的 iteration-level scheduling）每产生一个 token 就重新调度一次，有请求结束就立刻补进新的，位置几乎不会空着。

**PagedAttention：KV cache 不要预留整块。** 早期的做法替每个请求预留一整块连续空间，大小是它可能用到的最大长度。如果每个请求都预留 32K 的量（4.3 GB），32 GB 只放得下 7 个；但大多数请求实际只用 2,500 个 token，照实际用量可以放 97 个。vLLM 的 PagedAttention 借用操作系统虚拟内存的做法，把 KV cache 切成固定大小的 block（例如每块 16 个 token），用到才配一块，浪费只剩最后一块没填满的部分；多个请求也能共用相同内容的 block。

**RadixAttention：自动共用前缀。** 很多请求的开头相同：同一份系统提示词、同一段多轮对话的前面几轮、agent 每一步都带着的工具说明。SGLang 的 RadixAttention 用 radix tree（一种依前缀分支的树）记录所有请求的前缀，开头相同的部分只算一次 KV cache，大家共用。

**常见的 serving 引擎。**

| 引擎 | 适合 | 特色 |
|---|---|---|
| vLLM | 在 GPU 上服务很多用户 | PagedAttention、continuous batching |
| SGLang | 同上，特别是多轮对话与 agent | RadixAttention 自动重用前缀 |
| llama.cpp、Ollama | 在本地跑模型 | 使用 GGUF 量化格式，Mac 与一般电脑都能跑 |

Batching 提高整个系统的吞吐量，但每个人的 TPOT 会稍微变长。Batch 大小要在成本和延迟之间取舍。

### ★ 延迟和吞吐量怎么量？

延迟要分开量第一个字多久出来，以及之后产生文字的速度。系统效率则看吞吐量。三者会互相影响，报告时也要列出最慢的那些请求。

| 指标 | 意思 | 示例的数字 |
|---|---|---|
| **TTFT**（time to first token） | 送出请求到第一个 token 出现，等于排队 + prefill | 约 0.32 秒（不含排队） |
| **TPOT**（time per output token） | 之后每个 token 的平均间隔，决定流式文字出现的速度 | 单独跑 16 毫秒，batch 32 时 26.6 毫秒 |
| **Throughput**（吞吐量） | 整个系统每秒产生的 token 数，代表成本效率 | 单独跑每秒 62.5 个，batch 32 时约 1,200 个 |
| **Goodput** | 只计算符合延迟目标（SLO）的请求 | 见下方 |

一个请求的总延迟 ≈ TTFT + 输出 token 数 × TPOT。示例请求在 batch 32 下是 0.32 + 500 × 0.0265 ≈ 13.6 秒，其中 prefill 只占一小部分，所以缩短输出通常比缩短输入更能降低延迟。

**随 prompt 长度怎么变。** TTFT 大致和输入长度成正比：输入变 4 倍，prefill 的运算量也变 4 倍；输入很长时，attention 的成本随长度平方成长（每个 token 都要和前面每个 token 比一次），TTFT 增加得更快。TPOT 对输入长度不敏感，只因为每步要读的 KV cache 变多而缓慢增加。

**理论上限和实测的差距。** 「权重大小 ÷ 带宽」是 decode 速度的上限。实测通常明显慢于它：实际带宽达不到规格值、每一步还要读 KV cache、每一步有固定的程序开销，量化模型还要还原数值。比较时算「实测 ÷ 理论」的比例，比只看绝对数字更有意义。

**Goodput。** 例如目标是 TTFT 小于 1 秒、TPOT 小于 50 毫秒。系统每秒完成 10 个请求，其中 3 个超过目标，goodput 就是每秒 7 个。把 batch 开大可以让吞吐量更好看，但违反目标的请求变多，goodput 反而下降。

**P50 与 P99。** P50 是中位数，P99 是「99% 的请求比它快」的那个值。100 个请求里 98 个 TTFT 是 0.4 秒、2 个是 12 秒：平均约 0.63 秒，看起来不错；P50 是 0.4 秒，P99 却是 12 秒。

用户记得的是最慢的那几次，所以平均延迟好不代表体验好；延迟一定要报 P50 与 P99。TTFT 偶尔暴增时，原因常常不在模型本身，而是排队：前面刚好有几个很长的 prompt 在 prefill，或 KV cache 满了、新请求只能等。

### ★ 加速会改变输出吗？

加速方法先分两类：一类保证输出和原本一样（或概率分布相同），另一类用一点质量换速度或内存。选用前先问「它属于哪一类」，就知道需不需要重新评估质量。

| 方法 | 类别 | 怎么加速 | 代价 |
|---|---|---|---|
| FlashAttention | 不改变输出 | 重新安排 attention 的计算顺序，让中间结果留在 SRAM，少搬数据；结果和原本数学上相同 | 需要专门的 kernel（在 GPU 上跑的一段专用程序） |
| Prefix caching | 不改变输出 | 重用相同开头的 KV cache，跳过那段 prefill | 占内存；开头要完全相同 |
| Speculative decoding | 不改变输出分布 | 小模型先猜、大模型一次验证 | 要多跑一个小模型；猜错多时没好处 |
| 量化 | 近似 | 权重用更少的 bit 存，读得更快、更省内存 | 质量可能下降 |
| 蒸馏、剪枝 | 近似 | 换成更小的模型（← [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/) 的蒸馏），或拿掉不重要的权重 | 质量可能下降，还要重新训练 |

**Speculative decoding。** 利用的正是 decode 的 memory-bound：读一次权重处理 1 个位置和处理 5 个位置，花的时间差不多。所以让一个便宜的小模型（draft model）先猜接下来 4 个 token，再让目标模型（target model）一次检查这 4 个位置，成本约等于 decode 一步。假设前 3 个猜对：接受这 3 个，再加上目标模型在第一个猜错的位置自己给出的 1 个，这一轮就得到 4 个 token，原本要走 4 步。经过正确的接受规则（见下方展开），输出的概率分布和只用目标模型完全相同。猜中率越高越划算；batch 已经很大、GPU 接近 compute-bound 时，这个「验证几乎免费」的前提不成立，好处会变小。

**量化。** 示例 8B 改用 4-bit（每个参数 0.5 byte），权重从 16 GB 变成约 4 GB（加上缩放系数会再多一点），decode 上限从每 token 16 毫秒变成约 4 毫秒，还多出空间给 KV cache。常见做法：

- **GPTQ**：逐层调整量化后的权重，让该层输出的误差最小。
- **AWQ**：根据 activation 找出重要的权重通道（权重矩阵的某一栏），加以保护。
- **GGUF**：llama.cpp 使用的文件格式，包含多种量化等级，是本地跑模型最常见的格式；Ollama 默认下载的模型多半是 4-bit。

量化后，要用自己的评估数据重新测质量，因为不同任务受影响的程度不同。4-bit 带来的 4 倍加速也只是上限，实测通常达不到。

<details class="deep">
<summary>深入一点：speculative decoding 的接受规则与 FlashAttention 的做法</summary>

**接受规则**：对每个猜的 token x，draft model 给它的概率是 q(x)，目标模型给的是 p(x)。以 min(1, p(x) / q(x)) 的概率接受；一旦拒绝，就从 max(0, p − q) 重新 normalize（使总和为 1）后的分布抽一个 token 取代它，并丢掉后面所有猜测。如果全部接受，目标模型在最后一个位置再多给一个 token。可以证明这样产生的每个 token 都服从目标模型的分布 p。greedy decoding 下规则简化成：猜的 token 等于目标模型的 argmax 就接受。

**变体**：不一定要另一个模型。有的做法在目标模型上加几个小的预测头一次猜多个 token，有的从 prompt 里找相同的片段当猜测（适合「照抄大段输入」的任务，例如改写代码）。

**FlashAttention**：一般写法会先把 L × L 的 attention 分数表完整写回 HBM，再读出来做 softmax、乘上 V，搬运量随长度平方成长。FlashAttention 把 Q、K、V 切成小块（tiling），每次只把一小块搬进 SRAM，用「边算边更新」的 softmax（online softmax）累积结果，分数表从头到尾不写回 HBM。运算次数没变，搬运大幅减少。浮点运算的顺序不同，数值可能有极小的差异，但数学上是同一个结果。

</details>

### ★ Prompt caching 怎么运作？

两个 API 功能，背后都是推论层的机制：prompt caching 是 KV cache 的跨请求重用，constrained decoding 是在 decode 的每一步限制候选 token。

**Prompt caching。** API 的 prompt caching 就是 prefix 的 KV 重用：这次请求的开头和最近某个请求完全相同时，服务器直接拿出存好的 KV cache，跳过那段 prefill。示例请求的 2,000 个输入 token 里，如果前 1,500 个（系统提示词与工具说明）命中缓存，只需要 prefill 剩下的 500 个，TTFT 从 0.32 秒降到约 0.08 秒，那 1,500 个 token 也少了大部分计算，所以有缓存的输入 token 比较便宜。

缓存只认完全相同的前缀：开头改了一个字（例如在系统提示词最前面放了当下时间），之后的 KV cache 全部不同，整段都要重算；缓存也会在一段时间没用后过期。怎么安排 context 来提高命中率 → [S11 Context engineering](/zh-cn/stages/s11-context-engineering/)。

### ★ 怎么让输出符合 JSON 格式？

**Constrained decoding。** 每一步 decode 时，依照 JSON schema 或文法算出「目前允许哪些 token」，把其他 token 的概率设成 0，再从剩下的候选里选。例如输出已经是 `{"title": `，schema 规定 title 是字符串，这一步就不能选数字或 `{`，只能选能开始一个字符串的 token。所以只要生成正常结束，输出就符合文法。代价是每一步多一点计算，而且可能把模型推向它本来不太想选的 token（实际使用 → [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)）。

即使用了 constrained decoding，输出仍可能因 `max_tokens` 截断或模型拒答而不完整，程序端还是要检查。

<section class="deep-section">

### ○ 大规模 serving 还有什么？

既然 prefill 和 decode 的特性完全不同（一个 compute-bound、一个 memory-bound），可以把它们放到不同的 GPU 上，各自调整，叫 prefill / decode disaggregation（例如 DistServe、Mooncake）。KV cache 也可以分层存放：Mooncake、LMCache 等系统把暂时用不到的 KV cache 移到 CPU 内存或硬盘，需要时再搬回来，比重新 prefill 便宜。CacheBlend 则让不在开头的段落（例如 RAG 的检索结果）也能重用预先算好的 KV cache。想自己写 FlashAttention 这类 kernel，要学 CUDA 或 Triton。

</section>

## 实践

理解路线（不写程序）：做完「先试一下」就可以跳到自我检查。

### 先试一下（约 10 分钟）

**1.** GPU 甲：算力 200 TFLOPS、带宽 1,000 GB/s；GPU 乙：算力 100 TFLOPS、带宽 2,000 GB/s。跑示例 8B（16 GB 权重）给单一用户聊天，哪一张生成文字比较快？哪一张第一个字出来比较快（输入 2,000 token，同讲义示例）？

<details class="hint">
<summary>对照答案</summary>

生成（decode）看带宽：甲每个 token 16 毫秒，乙 8 毫秒，乙快一倍。第一个字（prefill，2,000 个输入 token）看算力：甲约 0.16 秒，乙约 0.32 秒，甲比较快。

</details>

**2.** 一个请求输入 4,000 个 token、输出 200 个 token，另一个输入 200 个、输出 4,000 个。用示例的数字估算，哪一个的总延迟比较长？为什么？

<details class="hint">
<summary>对照答案</summary>

第一个：prefill 约 0.64 秒 + decode 200 × 16 毫秒 = 3.2 秒，共约 3.8 秒。第二个：prefill 约 0.03 秒 + decode 4,000 × 16 毫秒 = 64 秒。第二个长得多：输出 token 一个一个写，每个都要读一次权重；输入是一起算的。

</details>

### 必做：推论计算器与本地实测

**目标**：用公式预测推论的内存与速度，再用实测验证，创建对数字的直觉。

**步骤**
1. 写一个计算器：输入模型的 `config.json`（层数、hidden size、attention head 数、KV head 数、head 维度、MLP 中间层大小 `intermediate_size`、词汇表大小、输入输出 embedding 是否共用 `tie_word_embeddings`）、数值格式、context 长度，输出参数量估计、权重大小、每个 token 的 KV cache 大小、指定长度的 KV cache 总量。
2. 再输入硬件的内存带宽，输出 decode 速度的理论上限（带宽 ÷ 每个 token 需读取的权重 byte 数）。
3. 用 [Qwen3-0.6B 的 config](https://huggingface.co/Qwen/Qwen3-0.6B/blob/main/config.json) 验算，再挑一个你有兴趣的模型。
4. 在本地用 Ollama（或 llama.cpp）跑一个小模型，对同一个 prompt 生成 128 个 token，重复 20 次，从回应中取出 prefill 与 decode 的时间。
5. 用 4 种长度的 prompt（例如约 256、1K、4K、8K token）各跑 5 次，记录 TTFT 与 TPOT。

**验收**
- 计算器对 Qwen3-0.6B（bf16）算出每个 token 的 KV cache 为 114,688 bytes，参数量约 6 亿（输入与输出 embedding 只算一次）。
- 一张表：理论 decode 上限、实测 TPOT 的中位数与 P90、两者比例，并写一句话解释差距。
- 一张图：TTFT 对 prompt 长度；说明 TTFT 和 TPOT 各自随 prompt 长度怎么变化，以及原因。

**提示**
- TypeScript：用 `fetch` 调用 Ollama 的 HTTP API，计算器本身不需要库。
- Python：`requests` 或 `ollama` 库；`config.json` 用 `json` 读即可。
- Ollama 的 [API](https://docs.ollama.com/api/usage) 会返回 `prompt_eval_count`、`prompt_eval_duration`、`eval_count`、`eval_duration`（单位是奈秒）。注意 `prompt_eval_duration` 只算没被缓存的 prompt token，`prompt_eval_cached_count` 是从缓存读出的数量。量 prefill 时把变动内容（例如一段随机字符串）放在 prompt **开头**：只改结尾的话，前面整段仍会命中缓存。每次确认 `prompt_eval_cached_count` 是 0。
- 用 Ollama 时先调大 context（见 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/#ollama-的-context-长度)）：默认可能只有 4K，步骤 5 的 4K、8K prompt 一定会碰到。
- 内存带宽查官方规格：Apple Silicon 写在各机型的技术规格页，NVIDIA 写在 GPU 的 datasheet。
- 量化过的模型（例如 Ollama 默认的 4-bit），每个参数不是 2 bytes，计算上限时要换算。
- 卡住时：
  - 重读：[KV cache](#-kv-cache-存什么占多少)（含「准备动手做」的参数量算式）、[GPU 的速度卡在哪？](#-gpu-的速度卡在哪)、[延迟和吞吐量怎么量？](#-延迟和吞吐量怎么量)
  - 延伸：zero-to-sglang Part I 的「Introduction to Inference」与「KV Cache」两章

<section class="deep-section">

### 进阶：模型项目 M5：KV cache、量化与 mini 推论服务器

**目标**：在 Qwen3-0.6B 上自己实践推论的关键组件，并用实测数字说明每个组件的效果。

**步骤**
1. 加载 [Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B) 的权重，自己写生成循环（先不用 KV cache）。
2. 加上 KV cache，比较生成 256 个 token 的时间。
3. 实践或套用权重量化（例如 int8 per-channel，再试 4-bit），比较质量、内存、TTFT、TPOT。质量用固定的 held-out 文字算 perplexity，或用 100 题有标准答案的题目算准确率。
4. 做一个 HTTP 推论服务器，先用 static batching，再改成 continuous batching。
5. 写一个负载测试工具，在并行数 1、4、16 下测量吞吐量与 TTFT 的 P50 / P99。
6. 读 [nano-vllm](https://github.com/GeeeekExplorer/nano-vllm)（约 1,200 行），把你的实践和它对照，列出它有而你没有的优化。

**验收**
- 正确性：20 个 prompt 在 greedy decoding、fp32 精度下，有无 KV cache 的输出完全相同。
- bf16：用 fp32 版生成的 token 序列当固定输入（teacher forcing），比较两种路径每一步转成 fp32 后的 log-softmax，报告最大绝对差（不设 1e-2 这类固定阈值：logit 在 10–30 时，bf16 相邻两个可表示值就差 0.06–0.125）；argmax 一致的步数 ≥ 99%；不一致的步，前两名 token 的概率差应 < 0.05（bf16 的浮点误差会让几乎同分的候选互换，这不是 bug）。
- 一张量化前后的表：质量指标、权重内存、TTFT、TPOT。
- 一张 static vs continuous batching 的表：三种并行数下的吞吐量与 P50 / P99 TTFT。
- 一份对照清单：nano-vllm 的至少 3 个优化，以及各自解决什么问题。

**提示**
- Python：PyTorch、`transformers`（只用来加载权重与 tokenizer）、FastAPI 或任何 HTTP 框架。
- **算力**：正确性可以在 CPU 上验证，但延迟与吞吐量的数字要在 NVIDIA GPU 上量才有意义，Mac 的 MPS 不适合这一步。租用 GPU 的费用通常比 M4 小模型后训练（[代号说明](/zh-cn/guide/how-to-use/#代号怎么读)）低，但仍请先实测。详见[模型项目总览](/zh-cn/projects/model-thread/)。
- 这一步的实测结果会在 S18 部署与架构用来和 API 比较成本。
- 卡住时：
  - 重读：[KV cache](#-kv-cache-存什么占多少)、[batching](#-怎么同时服务很多人)、[加速方法](#-加速会改变输出吗)
  - 延伸：zero-to-sglang Part II 的 KV cache、continuous batching 与 paged KV cache 章节；也可以对照 nano-vllm 的 scheduler 与 block manager

</section>

## 自我检查

1. 为什么 decode 是 memory-bound？把 batch 加大为什么能提高吞吐量？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：单一请求每个 token 都要读一遍全部权重，intensity 约 1，远低于 GPU 需要的约 100；batch 让多个 token 共用同一次读取。**常见错法**：以为 batch 让每个人都变快。**回读**：[GPU 的速度卡在哪？](#-gpu-的速度卡在哪)

   </details>

2. 一个模型要服务 32K token 的长对话，内存除了权重还要算什么？怎么估？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：KV cache = 2 × 层数 × KV head 数 × head 维度 × byte 数 × token 数；示例 8B 的一段 32K 对话约 4.3 GB，同时服务几段就乘几倍。**常见错法**：只算权重，忘了 KV cache 随 token 数成长。**回读**：[KV cache 存什么、占多少？](#-kv-cache-存什么占多少)

   </details>

3. FlashAttention 和 int4 量化都能让推论变快，它们在「是否改变输出」上有什么差别？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：FlashAttention 只改计算顺序，数学上结果相同；int4 量化是近似，质量可能下降，要用自己的评估数据重测。**常见错法**：把两者都当成「质量不变」的加速。**回读**：[加速会改变输出吗？](#-加速会改变输出吗)

   </details>

4. 为什么 API 对「有缓存的输入 token」收比较便宜的价格？什么情况下缓存会失效？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：命中的前缀直接拿存好的 KV cache，跳过 prefill 的计算；前缀改了任何一个字（例如最前面放了时间），或一段时间没用而过期，就失效。**常见错法**：以为缓存存的是「回答」。**回读**：[Prompt caching 怎么运作？](#-prompt-caching-怎么运作)

   </details>

5. 情境题：你的聊天服务平均延迟很好，但用户抱怨偶尔要等十几秒才看到第一个字。你会看哪些指标、怀疑哪些原因？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：看 TTFT 的 P99 而不是平均；怀疑排队：前面有很长的 prompt 在 prefill，或 KV cache 满了新请求只能等。**常见错法**：只看平均，或直接怪模型太慢。**回读**：[延迟和吞吐量怎么量？](#-延迟和吞吐量怎么量)

   </details>

6. 把示例 8B 的权重换成 int8（每个参数 1 byte），KV cache 维持 bf16。一段 32K token 的对话，权重和 KV cache 各要多少内存？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：权重减半成 8 GB；KV cache 和权重格式无关，仍约 4.3 GB。**常见错法**：把 KV cache 也跟着减半。**回读**：[KV cache 存什么、占多少？](#-kv-cache-存什么占多少)

   </details>

<section class="deep-section">

## 延伸阅读

讲义已经涵盖这一章需要的内容。下面的数据适合想看原始出处、对照真实系统、或跟着别人一步一步写推论服务器的人，都不是必读。

### 跟着写程序

- [vLLM](https://github.com/vllm-project/vllm) 与 SGLang 的源代码：读完 nano-vllm 后，可以挑一个模块（scheduler 或 KV cache manager）对照真实系统怎么处理讲义略过的细节。

### 原始论文与综述

- [Kwon et al. 2023, Efficient Memory Management for LLM Serving with PagedAttention](https://arxiv.org/abs/2309.06180) — vLLM 论文。第 1–3 节量化了 KV cache 预留整块的浪费，第 4.1–4.3 节是 PagedAttention 与 KV cache manager 的完整设计。
- [Yu et al. 2022, Orca](https://www.usenix.org/conference/osdi22/presentation/yu)（OSDI '22）— continuous batching 的出处，含调度的细节。
- [Zheng et al. 2023, SGLang](https://arxiv.org/abs/2312.07104) — RadixAttention 的出处，说明前缀树怎么管理与淘汰。
- [Dao et al. 2022, FlashAttention](https://arxiv.org/abs/2205.14135) — IO-aware 的精确 attention，有完整的分块算法与搬运量分析。
- [Leviathan et al. 2022, Fast Inference from Transformers via Speculative Decoding](https://arxiv.org/abs/2211.17192) — 接受规则为什么不改变输出分布的证明，以及加速比的分析。
- [Welleck et al. 2024, From Decoding to Meta-Generation](https://arxiv.org/abs/2406.16838) — 推论时算法的完整综述，含 speculative decoding 与效率。

### 书与概览

- [Kaggle: Foundational Large Language Models & Text Generation](https://www.kaggle.com/whitepaper-foundational-llm-and-text-generation)（2025-02）— 推论加速（Accelerating inference）一节同样把加速方法分成会近似输出与不改变输出两类，列出更多方法。
- Chip Huyen《AI Engineering》（付费书）第 9 章（Inference Optimization）— [配套 repo](https://github.com/chiphuyen/aie-book) 有摘要。从应用工程师的角度看完整的推论优化地图。

### 课程

- [CMU 15-442 ML Systems](https://mlsyscourse.org/schedule)、[CMU 11-868 LLM Systems](https://llmsystem.github.io/llmsystem2026spring/docs/Syllabus) — GPU 与 serving 系统的讲次与论文清单；P/D disaggregation（DistServe、Mooncake）、KV cache 压缩与管理（CacheGen、Mooncake）及非前缀 KV 重用（CacheBlend）可在 2026 春季 11-868 的清单中找到。
- [MIT 6.5940 TinyML and Efficient AI](https://hanlab.mit.edu/courses/2024-fall-65940) — 量化 lab 与「在笔记本电脑上部署 LLM」的 lab。
- [Stanford CS25 Transformers United V6](https://web.stanford.edu/class/cs25/) — Charles Frye（Modal）谈 production serving 的讲座。

### 中文资源

- [datawhalechina/zero-to-sglang](https://github.com/datawhalechina/zero-to-sglang) — 简中 / 英文；Datawhale 与 RadixArk（SGLang 团队创立的公司）合作的课程，部分章节由 SGLang 核心成员撰写。Part I（概念，不需 GPU）与 Part II（自己写 mini-sglang）可补充本章的概念与程序。2026-12-08 查看时，README 标示 Part 0–IV 文字章节都已完成，配套视频仍在制作。
- [datawhalechina/diy-llm](https://github.com/datawhalechina/diy-llm) — 简中；第 6 章（GPU 与 FlashAttention）、第 7 章（GPU 编程与 Triton）、第 10 章（KV cache、speculative decoding、量化、continuous batching）。

</section>
