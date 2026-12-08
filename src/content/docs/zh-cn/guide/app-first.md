---
# Generated from src/content/docs/guide/app-first.md by scripts/zh-cn.mjs. Do not edit.
title: 应用路线与模型速成
head:
  - tag: title
    content: LLM 应用开发入门路线与模型速成｜Token2Agent
description: 想做 LLM 应用的推荐路线：读完 S0 AI 系统概观后，用模型速成补齐 token、sampling、context window 与成本等必要概念，接着直接进入 S6–S19 的应用与 agent 实践。
sidebar:
  order: 3
  label: 应用路线与模型速成
prev:
  link: /zh-cn/stages/s00-big-picture/
  label: S0 AI 系统概观
next:
  link: /zh-cn/stages/s06-llm-api/
  label: S6 LLM API 与应用基本功
---

想做出 AI 应用或 agent 的人，走这条路线就够了：

1. **[S0 AI 系统概观](/zh-cn/stages/s00-big-picture/)**：先看懂一个 AI 系统由哪些部分组成。
2. **模型速成**（本页下半部）：做应用最少要知道的模型知识，十个主题，每个几段话。
3. **Part II 到 Part VI**（S6–S19）：从 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)开始，按顺序走到 S19 真实 agent 系统与毕业专题。

Part I 模型原理（S1–S5）介绍神经网络、Transformer、预训练、后训练与推论，用到较多数学，属于**选修的深入路线**。应用路线可以直接完成 Part II 到 Part VI（S6–S19）。后面的章节用到模型知识时，会先连回本页的速成段落，再以「深入：S2 Transformer 与 decoding」这类标记，指出 Part I 的对应章节。

## 适合谁

- 想把 LLM 接进产品、做出能用的系统的工程师，也就是业界说的 AI 工程师（用现成模型做产品，不从头训练模型）。
- 没有机器学习背景，想先知道「这些东西怎么用、为什么这样设计」的人。
- 不写程序、只想看懂的人（理解路线）：读完下面「现在要懂的四件事」就直接进 S6 LLM API 与应用基本功，各章只读主线、做「先试一下」与自我检查。
- 时间有限，希望早点交出看得到的成果（实践路线）。第一个成果是 S6 LLM API 与应用基本功的系统项目进阶题 A6 流式聊天与 trace：一个能流式的聊天界面，界面可以用 Gradio、Chainlit 或 CLI，不必写前端。

想研究或训练模型、做推论基础设施的人，请把 Part I 也走完（从 S0 AI 系统概观依次走到 S19 真实 agent 系统与毕业专题）。

每章的**必做题**构成主线。**进阶题**则是选做的长期项目，在浅显模式下收合，分为系统项目（A6–A19，每章在自己的 AI 应用上增加能力）与模型项目（M1–M5，在 Part I 训练小模型）。

## 什么时候值得读 Part I

走应用路线时，可以先学做法，需要理解原理时再读对应章节。各主题的对照如下，代号读法见[代号怎么读](/zh-cn/guide/how-to-use/#代号怎么读)：

| 你在哪一章 | 会用到的模型知识 | 深入阅读 |
|---|---|---|
| [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)、[S18 部署与架构](/zh-cn/stages/s18-deployment/) | 输入与输出 token 的计价差异、延迟的组成 | [S5 推论与 serving](/zh-cn/stages/s05-inference/) |
| [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) | constrained decoding 怎么保证格式 | [S5 推论与 serving](/zh-cn/stages/s05-inference/) |
| [S8 Evals 方法论](/zh-cn/stages/s08-evals/) | logprobs 与信心、sampling 造成的随机性 | [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/) |
| [S9 检索与 RAG](/zh-cn/stages/s09-rag/) | 微调 embedding 模型（A9 附引用的 RAG） | [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)、[模型项目](/zh-cn/projects/model-thread/) |
| [S11 Context engineering](/zh-cn/stages/s11-context-engineering/) | prompt caching 为什么省钱 | [S5 推论与 serving](/zh-cn/stages/s05-inference/) |
| [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) | reward hacking、蒸馏 router（A14 agent evals 与优化） | [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/) |
| [S18 部署与架构](/zh-cn/stages/s18-deployment/) | 自架与 API 的成本比较（A18 多用户部署用 M5 迷你推论服务器的实测数字） | [S5 推论与 serving](/zh-cn/stages/s05-inference/)、[模型项目](/zh-cn/projects/model-thread/) |

想补应用相关的原理，可以先挑小节，不必一次读完整个模型章节：走完 S8 Evals 方法论后，读 [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/) 的分词与 decoding 两节，或 S5 推论与 serving 开头的例子与 prefill / decode 一节。走完 [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)后，可以对照 S4 Post-training 与 reasoning 的[奖励漏洞](/zh-cn/stages/s04-post-training/#-为什么会钻奖励漏洞)与[蒸馏](/zh-cn/stages/s04-post-training/#-小模型怎么向大模型学)两节；想读懂完整的训练机制与推导，再依 S1–S4 的前置顺序读。数学工具（softmax、标准误、bootstrap 等）见[数学补给](/zh-cn/guide/math-refresher/)。

## 模型速成

先读「现在要懂的四件事」，再进入 S6 LLM API 与应用基本功。「之后用到再查」可以先记住名称，用到时回来读。每段都附上 Part I 的深入章节，作为选读。

:::tip[怎么读这一节]
先读「现在要懂的四件事」；「之后用到再查」可以先略读，用到时再回来。不需要先完成模型原理章节或实践题，就能继续 S6 LLM API 与应用基本功。
:::

### 现在要懂的四件事

开始 S6 LLM API 与应用基本功前，要先懂 token、文字生成、context，以及成本与延迟。文字生成会分成 Next-token 与 Sampling 两段说明。

#### Token 与分词

模型读到的不是字符，而是 token。Tokenizer 会用 BPE 等算法，把常一起出现的字符合并成 token，再转成整数供模型处理。一个英文单字通常是一到两个 token，中文常是一到两个字一个 token。

同样意思的中文会不会比英文花更多 token，要看 tokenizer。词汇表小或以英文为主时，差距较大；新一代多语 tokenizer 的差距小得多。API 计价、context 上限与速度都以 token 计算，所以 token 较多也会更贵、更占 context。数不清单字字母、算术不稳等问题，也和这种切法有关。→ [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)

#### Next-token prediction

LLM 根据前面的所有 token，预测下一个 token 的概率。生成回答时，会反复预测、挑选一个 token、接到后面，再继续预测，直到结束。对话、工具调用和 JSON 输出，都由这个机制产生，只是格式不同。

模型由数十亿个称为参数或权重的数字组成，训练会调整这些数字，让预测更准。生成时没有查数据库的动作，事实来自训练学到的统计规律，因此可能产生看似合理却错误的内容，也就是幻觉。→ [S1 神经网络基础](/zh-cn/stages/s01-neural-networks/)、[S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)

#### Sampling 与 temperature

模型每一步给出概率后，由 sampling 决定挑哪个 token。Temperature 调整概率分布的集中程度。低温，例如 0–0.3，几乎都挑最可能的 token，输出较稳定；高温则让较不可能的 token 也有机会被选中，输出更多样，也更容易出错。即使 temperature 设为 0，也不保证每次输出完全相同。测试时要用 S6 LLM API 与应用基本功的方法，处理这种变动。→ [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)、[S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)

<details class="deep">
<summary>深入一点：top-p，以及不接受这些参数的 API</summary>

- **Top-p** 只在累积概率达到 p 的候选里抽样。
- 温度设 0 仍会变，是因为服务器端的批量处理与浮点运算顺序都可能造成差异。
- 部分 API 已不接受这些参数（例如 Claude 带 `temperature` 会回 400，见 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/#sampling-参数的限制)），稳定性要靠 prompt、structured output 与测试方法；需要调 temperature 的练习请用本地模型（Ollama、llama.cpp）。

</details>

#### Context window

Context window 是模型单次处理的 token 上限，系统提示词、对话历史、检索结果、工具输出，加上模型的输出，都算在内。内容越多，成本与延迟越高，模型在长 context 里找出关键信息的能力也会下降。因此要选择放哪些内容，这会在 S11 Context engineering 说明。S9 检索与 RAG 则介绍只放相关段落的方法。→ [S9 检索与 RAG](/zh-cn/stages/s09-rag/)、[S11 Context engineering](/zh-cn/stages/s11-context-engineering/)

#### 成本与延迟的基本功

API 费用约为「输入 token 数 × 输入单价 + 输出 token 数 × 输出单价」。输出单价通常是输入的好几倍，命中缓存的输入则通常更便宜，原理见下方〈KV cache〉。推理模型（reasoning model）在回答前产生的思考 token，一般也按输出计价，而且常比最后的回答还多。

延迟大致是 TTFT，也就是第一个 token 出现前的时间，再加上「输出 token 数 × 每个 token 的时间」。TTFT 随输入长度增加，但缩短输出通常更能降低总延迟。常见做法包括换小模型、限制输出长度，以及固定 prompt 开头来提高缓存命中率；流式则让用户更早看到内容。从 S6 LLM API 与应用基本功起，每次调用都要记录 token 数、成本与延迟，才能据此优化。→ [S5 推论与 serving](/zh-cn/stages/s05-inference/)、[S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)、[S18 部署与架构](/zh-cn/stages/s18-deployment/)

### 之后用到再查

下面五个主题，S6 LLM API 与应用基本功之后的页面用到时会连回来。现在先知道名字和用途就好，每段最后写了什么时候值得回来读。

#### Logits 与 softmax

模型最后一层会替词汇表里的每个 token 打分，这个分数叫 logit。Softmax 把分数转成加总为 1 的概率，分数越高，概率越大。Temperature 则是在 softmax 前，把 logits 除以 T。有些 API 会返回概率的对数，也就是 logprobs，S8 Evals 方法论会用它衡量模型的把握程度。手算例子见[数学补给](/zh-cn/guide/math-refresher/#logitssoftmax-与-temperature)。→ [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)

**什么时候回来读**：S8 Evals 方法论用 logprobs 判断模型有多确定时。

#### KV cache，以及为什么输出 token 比较贵

模型处理请求分两个阶段。Prefill 一次并行处理整段输入，并把每个 token 的中间结果存成 KV cache；decode 每次只产生一个 token，而每产生一个，都要把整个模型的权重从内存读一遍。所以输入 token 可以大量并行处理、比较便宜，输出 token 只能一个一个来、比较贵也比较慢，API 价目表上输出单价通常是输入的好几倍。Prompt caching 就是重用相同开头的 KV cache：如果每次请求的开头（例如系统提示词）都一样，那段的计费比较便宜，处理也更快。→ [S5 推论与 serving](/zh-cn/stages/s05-inference/)

**什么时候回来读**：S11 Context engineering 讲 prompt caching 为什么省钱之前。

#### 训练阶段：pretrain → SFT → 偏好 / RL → reasoning

LLM 的训练大致分成几个阶段。Pretraining 用大量网络文字训练 next-token prediction，得到只会「接着写」的 base model，知识大多在这个阶段学到。SFT 用「指令 → 好回答」的数据教它听指令、用对话格式回答。偏好学习（RLHF、DPO）用人类对回答的比较，让它更有用、更安全。最近的 reasoning model 再用可自动验证答案的任务（数学、程序）做强化学习（也常搭配蒸馏），让模型学会先写出很长的思考过程再回答，所以它们更擅长难题，但也更慢、花更多 token。→ [S3 Pretraining 与 scaling](/zh-cn/stages/s03-pretraining/)、[S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)

**什么时候回来读**：[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)和 [S16 安全与治理](/zh-cn/stages/s16-security/)提到 reward hacking、model spec 时。

#### Chat template

你送给 API 的 messages（system、user、assistant、工具调用与工具结果）不会原封不动进入模型。服务器会用 chat template 把它们串成一整段文字，用特殊 token 标出每则消息的角色与边界，例如 Qwen 系列的 `<|im_start|>user` … `<|im_end|>`；模型看到的就是这段文字，接着预测 assistant 的下一个 token。工具调用也是模型依 template 规定的格式输出的一段文字，再由服务器解析成结构化的 tool call。训练与推论用的 template 必须一致；用 API 时厂商会处理，自己跑开源模型时要用 tokenizer 提供的 template。→ [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)、[S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)

**什么时候回来读**：[S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) 看工具调用的原始样子时。

#### 微调能做什么、不能做什么

微调（fine-tuning）适合调整模型的**行为**，例如输出格式、语气、风格、窄任务的表现，或把大模型的能力蒸馏到更小、更便宜的模型。会变动的**知识**则通常用 RAG 更可靠，因为数据更新后不必重新训练，也能提供引用来源。

少量数据的 SFT 微调，通常也无法教会模型原本做不到的推理能力。这类能力主要来自大规模 RL，或大量强模型解题示例的 SFT，也就是蒸馏，详见 S4 Post-training 与 reasoning。微调还可能让其他能力退步。因此先改善 prompt，知识问题先用 RAG，最后才考虑微调，并先准备评估数据来检查效果。→ [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)、[S9 检索与 RAG](/zh-cn/stages/s09-rag/)

**什么时候回来读**：S9 检索与 RAG 决定该用 prompt、RAG 还是微调时。


## 速成检查

走进 S6 LLM API 与应用基本功之前，试着回答这几题。答不出来的，回到对应的段落或章节。

1. 为什么同一段话翻成中文后，API 费用可能变高？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：计价以 token 计，不是字数；中文在某些 tokenizer 上 token 数较多。**常见错法**：以为中文字少所以比较便宜。**回读**：[Token 与分词](#token-与分词)

   </details>

2. 把 temperature 设成 0，可以当作「测试永远会得到相同输出」的保证吗？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：不行，服务器端的处理仍可能让输出不同。**常见错法**：用「输出完全相同」当测试的通过条件。**回读**：[Sampling 与 temperature](#sampling-与-temperature)

   </details>

3. 一个请求的输入是 10,000 token、输出是 500 token；另一个输入 500、输出 10,000。哪一个比较慢？哪一个比较贵？为什么？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：输出一个一个产生，所以输出多的那个比较慢；输出单价通常是输入的好几倍，所以它通常也比较贵。**常见错法**：只看总 token 数，以为两个差不多。**回读**：[成本与延迟的基本功](#成本与延迟的基本功)

   </details>

4. （之后用到再查）公司想让模型回答最新的产品规格，同事提议用规格书微调模型。你会怎么建议？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：会变动的知识用 RAG，微调适合改变行为。**常见错法**：以为微调后模型就能可靠地背出新规格。**回读**：[微调能做什么、不能做什么](#微调能做什么不能做什么)

   </details>

<section class="deep-section">

## 选读：实践与视频

这些是想深入模型原理时的选项，都不是进入 S6 LLM API 与应用基本功的前置。

- **想实践 tokenization 与 sampling**：先读 [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/) 的分词与 decoding 小节，再做该章的[「从零写 BPE 与 sampling」](/zh-cn/stages/s02-transformer/#必做从零写-bpe-与-sampling)。需要基本程序能力、UTF-8 byte 的概念，以及 logits、softmax、temperature、top-k 与 top-p；数学背景见[数学补给](/zh-cn/guide/math-refresher/#logitssoftmax-与-temperature)。不需要先完成 M1 模型项目，但不能只靠本页速成内容直接做。这是 S2 的必做题，对只走应用路线的人是额外选读。
- **想用视频补模型原理**：[台大 李宏毅 生成式 AI 导论 2024](https://speech.ee.ntu.edu.tw/~hylee/genai/2024-spring.php)（繁中）第 6–8 讲分别介绍预训练、指令微调与 RLHF；第 10 讲介绍 Transformer 与文字接龙。依想补的主题挑一讲即可，不需要先看完这四讲。

</section>
