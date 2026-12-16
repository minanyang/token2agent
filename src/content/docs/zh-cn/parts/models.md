---
# Generated from src/content/docs/parts/models.md by scripts/zh-cn.mjs. Do not edit.
title: Part I 模型原理
head:
  - tag: title
    content: LLM 原理入门：从神经网络到推论（Part I）｜Token2Agent
description: Part I 模型原理（S1–S5）由下往上说明 LLM 怎么运作：神经网络怎么学、Transformer 怎么生成文字、预训练与后训练各给了模型什么，以及推论为什么慢又贵。这是选修的深入路线。
---

Part I 模型原理（S1–S5）回答一个问题：一个 LLM 从训练到回应一个请求，内部发生了什么？五章由下往上走：先看神经网络怎么从错误中学习，再看 Transformer 怎么一个 token 一个 token 生成文字，接着是预训练与后训练分别给了模型什么能力，最后是推论时的速度与成本从哪里来。

这是**选修的深入路线**。想做 AI 应用或 agent 的人，读完 [S0 AI 系统概观](/zh-cn/stages/s00-big-picture/) 后走[模型速成](/zh-cn/guide/app-first/#模型速成)就能直接进入 [Part II 应用基础](/parts/applications/)；应用各章用到模型概念时，会标出「深入：Sn」，需要时再回来读。什么情况值得读这一段，见[应用路线页](/zh-cn/guide/app-first/#什么时候值得读-part-i)。

:::note[这一段]
**前置**：[S0 AI 系统概观](/zh-cn/stages/s00-big-picture/)。读讲义主线不要求程序或微积分背景；用到的数学在[数学补给](/zh-cn/guide/math-refresher/)。必做题需要 Python 或 TypeScript 基础。

**衔接**：→ [Part II 应用基础](/parts/applications/)（S6–S8）
:::

## 五章各解决什么问题

| 章 | 解决的问题 | 读完讲义能 |
|---|---|---|
| [S1 神经网络基础](/zh-cn/stages/s01-neural-networks/) | 模型怎么「学」 | 说出训练循环的四步各做了什么，用「倍率相乘」解释 backprop，并从一条 loss 曲线指出可能的问题 |
| [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/) | 文字怎么变成下一个 token | 画出文字到下一个 token 的流程，解释 attention、mask 与 sampling 各做了什么 |
| [S3 Pretraining 与 scaling](/zh-cn/stages/s03-pretraining/) | base model 的能力从哪来 | 说出一次 pretraining 从准备数据、决定规模到多卡训练的流程，以及每一步在防什么问题 |
| [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/) | base model 怎么变成助手与推理模型 | 用一道例题说明 base、instruct、reasoning model 的回答差在哪，各靠哪一种训练信号得到 |
| [S5 推论与 serving](/zh-cn/stages/s05-inference/) | 推论为什么慢、怎么加速 | 用示例数字说明一个请求的时间花在 prefill 还是 decode，以及 KV cache、batching 各解决什么问题 |

## 读完这一段要记住的事

- 模型会「学」，是因为有个分数衡量它错多少，再一点点调整参数让它少错（S1）。
- 回答是一个 token 一个 token 生成的，每次依规则从概率里挑一个（S2）。
- 能力和缺陷多半在数据阶段就决定；同样算力下，数据干净常比数量多有用（S3）。
- 模型只追求给它的分数；分数和真正目标有落差，它就会钻漏洞（S4）。
- 生成文字的速度多半卡在从内存搬模型的速度，而不是运算能力（S5）。

## 模型项目做到哪里

模型项目（M1–M5）是这一段的进阶题，在每一章亲手训练或改造一个小模型：

- **M1 micrograd 与 makemore MLP**（S1）：从自己的 autograd 出发，做出字符级语言模型，练训练诊断。
- **M2 tiny GPT，升级成 Llama 组件**（S2）：从零写 GPT，再逐一换成 Llama 类模型的组件。
- **M3 小模型 pretraining 与迷你 scaling 实验**（S3）：用三种大小的模型画出 loss 对 compute 的曲线。
- **M4 Qwen3 小模型的 SFT → LoRA → DPO → GRPO**（S4）：依次做完四种后训练，每一步都和 base 比较。
- **M5 KV cache、量化与 mini 推论服务器**（S5）：写出生成循环与支持 continuous batching 的服务器。

各步骤的验收标准与算力需求见[模型项目](/zh-cn/projects/model-thread/#五个步骤)。
