---
# Generated from src/content/docs/projects/model-thread.md by scripts/zh-cn.mjs. Do not edit.
title: 模型项目（M1–M5）
head:
  - tag: title
    content: 亲手实践 LLM 各环节：五个 Python 项目（M1–M5）｜Token2Agent
description: 用 Python 亲手做过 LLM 各环节的五个项目：手写 autograd、从零写 GPT、小模型 pretraining，再拿开源的 Qwen3 小模型做 SFT 到 GRPO 的后训练，并写出自己的推论服务器，贯穿 S1–S5 模型原理。
sidebar:
  order: 1
---

模型项目是 Part I 模型原理（S1–S5）的进阶实践，分五步，从手写梯度做到自己的推论服务器。重点是亲手做过 LLM 的各个环节，不要求训练出实用模型。之后遇到 API 价格、延迟、微调效果与量化质量的数字，就有依据判断是否合理。

Part I 五章各有一题**必做题**，可以独立于模型项目完成。模型项目属于**进阶题**，各步会沿用前面的代码。M1–M5 的云端 GPU 费用主要在 M4 小模型后训练与 M5 迷你推论服务器，合计约数十美元，仍会随设置大幅变动，要先实测。

## 环境

模型项目使用 Python，配合以 Python 为主的 PyTorch、Hugging Face 训练与推论工具链。从 S6 LLM API 与应用基本功开始的系统项目，则可选 TypeScript 或 Python。

- **Python** 3.11 以上，用 `uv` 或 `venv` 为模型项目建一个独立环境。
- **核心库**：PyTorch；M4 小模型后训练与 M5 迷你推论服务器再加上 `transformers`、[TRL](https://huggingface.co/docs/trl)、[PEFT](https://huggingface.co/docs/peft)。
- **实验追踪**：[Weights & Biases](https://docs.coreweave.com/products/wandb) 有免费个人方案；不想注册可以用 TensorBoard 或自己写 CSV。从 M1 makemore MLP 开始就养成记录每次执行的习惯。
- **版本管控**：每个实验的设置（数据、超参数、seed）都要能重跑；结果表格里的每个数字都要能追到是哪一次执行。

## 算力

| 步骤 | 建议硬件 | 说明 |
|---|---|---|
| M1–M3（micrograd 与 MLP、tiny GPT、小模型 pretraining） | 笔记本电脑 CPU 或 Apple Silicon（MPS） | 模型可从百万参数等级试跑；M3 要训练多种大小并做去重对照，完整时间取决于硬件、数据量与步数，先量每步时间再估算 |
| M4 小模型后训练 | 租用 NVIDIA GPU | Colab、Modal、Lambda 等。预估**数十美元等级，需实测** |
| M5 迷你推论服务器 | 正确性可用 CPU；性能数字需 NVIDIA GPU | 费用通常比 M4 小模型后训练低，仍需实测 |

几个注意事项：

- **Mac MPS 的限制**：PyTorch 的 MPS 后端能跑前三步 M1–M3，但部分算子不支持或较慢，混合精度与量化的支持也不如 CUDA。M4 小模型后训练的 TRL 训练与 M5 迷你推论服务器的性能测量不建议在 Mac 上做。
- **费用怎么估**：先用最小设置（少量数据、少量步数）跑一次，量出每步时间，再乘上完整设置的步数。租用时记得设置自动关机或预算上限。
- **免费选项**：Colab 免费版的 GPU 也许能跑 0.6B 模型的 LoRA，但可用时数与内存都不保证，适合试做，不适合当成主要环境。

## 五个步骤

### M1：micrograd 与 makemore MLP（[S1](/zh-cn/stages/s01-neural-networks/)）

从必做题的 scalar autograd 出发，改用 PyTorch tensor，在 names 数据集上把字符级语言模型从 bigram 做到 MLP。重点是训练诊断：初始 loss 是否合理、activation 是否饱和、多组超参数怎么比较。验收是 MLP 的 val loss 比 bigram 低至少 0.15，并附上修正初始化前后的数字。

### M2：tiny GPT，升级成 Llama 组件（[S2](/zh-cn/stages/s02-transformer/)）

从零写 GPT，在 tiny Shakespeare 上训练，换上自己训练的 BPE tokenizer，再逐一换成 RMSNorm、RoPE、SwiGLU、GQA。过程中手算参数量，与程序统计对照，并用不同 sampling 设置生成文字。这些练习能帮助你读懂大部分 Llama / Qwen 类 dense 模型的 `config.json`；MoE、MLA 等字段则要再对照 S2 Transformer 与 decoding。

### M3：小模型 pretraining 与迷你 scaling 实验（[S3](/zh-cn/stages/s03-pretraining/)）

用三种大小的模型在同一份数据上 pretraining，画出 loss 对 compute 的曲线，并和 Chinchilla 的估计比较；再用必做题的 MinHash 程序去重，看数据质量对 loss 的影响。想走完整的现代流程，可以改用 [nanochat](https://github.com/karpathy/nanochat)，但完整版需要租用 8×H100 节点。

### M4：Qwen3 小模型的 SFT → LoRA → DPO → GRPO（[S4](/zh-cn/stages/s04-post-training/)）

以 Qwen3-0.6B-Base（或 1.7B-Base）为起点，依次做全参数 SFT、LoRA、DPO，最后在数学题上做 GRPO。每一步都用同一套 held-out 评估和 base 比较，数字附信赖区间，并记录至少一个 reward hacking 或 sycophancy 的实例。这是模型项目最花钱的一步。

### M5：KV cache、量化与 mini 推论服务器（[S5](/zh-cn/stages/s05-inference/)）

在 Qwen3-0.6B 上自己写生成循环、加上 KV cache、做权重量化，最后写一个支持 continuous batching 的 HTTP 服务器，并在不同并行数下测量吞吐量与 TTFT。完成后对照 [nano-vllm](https://github.com/GeeeekExplorer/nano-vllm) 的实践，找出自己还缺哪些优化。

## 和系统项目的桥接

模型项目的技术会在系统项目（[系统项目总览](/zh-cn/projects/system-thread/)）的三个地方再用到：

- **微调 embedding 模型**（[A9 附引用的 RAG](/zh-cn/stages/s09-rag/)）：用 M4 小模型后训练学到的微调流程与评估习惯，在自己的数据上微调检索用的 embedding 模型，并比较微调前后的 Recall@k。
- **从 trace 蒸馏 router**（[A14 agent evals 与优化](/zh-cn/stages/s14-agent-evals/)）：把系统累积的 trace 当成训练数据，训练一个小型分类器或 router，决定请求该交给哪个模型或哪条流程。数据准备与「附信赖区间的前后比较」都是 M4 小模型后训练的延续。
- **自架与 API 的比较**（[A18 多用户部署](/zh-cn/stages/s18-deployment/)）：用 M5 迷你推论服务器量到的 TTFT、TPOT、吞吐量与 GPU 时薪，估算自架的每百万 token 成本，和 API 价格并列比较。

只走[应用路线](/zh-cn/guide/app-first/)的人，可以先略过这三个桥接，等读 Part I 模型原理（S1–S5）时再回来做。
