---
title: Part I Models
head:
  - tag: title
    content: 'How LLMs Work: Neural Nets to Inference (Part I) | Token2Agent'
description: Part I Models (S1–S5) explains how an LLM works from the bottom up — how a neural network learns, how a Transformer generates text, what pretraining and post-training give the model, and why inference is slow and expensive. An optional deep route.
---

Part I Models (S1–S5) answers one question: what happens inside an LLM, from training to answering a request? The five chapters go from the bottom up. First, how a neural network learns from its mistakes. Then how a Transformer generates text one token at a time. Next, what pretraining and post-training each give the model. Finally, where the speed and cost of inference come from.

This is an **optional deep route**. If you want to build AI applications or agents, read [S0 AI Systems Overview](/en/stages/s00-big-picture/), then the [Model Crash Course](/en/guide/app-first/#model-crash-course), and go straight to [Part II Applications](/en/parts/applications/). When an application chapter relies on a model concept, it marks it "deeper: Sn" so you can come back when you need it. For when this part is worth reading, see [the application route](/en/guide/app-first/#when-part-i-is-worth-reading).

:::note[This part]
**Prerequisites**: [S0 AI Systems Overview](/en/stages/s00-big-picture/). The lectures don't assume programming or calculus; the math they use is in the [Math Refresher](/en/guide/math-refresher/). The core exercises need basic Python or TypeScript.

**Next**: → [Part II Applications](/en/parts/applications/) (S6–S8)
:::

## What each chapter solves

| Chapter | The problem | After the lecture you can |
|---|---|---|
| [S1 Neural Network Basics](/en/stages/s01-neural-networks/) | How a model "learns" | Say what each of the four steps of the training loop does, explain backprop as multiplying rates, and spot likely problems in a loss curve |
| [S2 Transformers and Decoding](/en/stages/s02-transformer/) | How text becomes the next token | Draw the path from text to the next token and explain what attention, masking and sampling each do |
| [S3 Pretraining and Scaling](/en/stages/s03-pretraining/) | Where a base model's abilities come from | Walk through a pretraining run, from preparing data and choosing a scale to multi-GPU training, and say what problem each step guards against |
| [S4 Post-training and Reasoning](/en/stages/s04-post-training/) | How a base model becomes an assistant and a reasoning model | Use one example problem to show how base, instruct and reasoning models answer differently, and which training signal produces each |
| [S5 Inference and Serving](/en/stages/s05-inference/) | Why inference is slow and how to speed it up | Use example numbers to show whether a request's time goes to prefill or decode, and what the KV cache and batching each solve |

## What to remember from this part

- A model "learns" because a score measures how wrong it is, and its parameters are nudged to make it less wrong (S1).
- An answer is generated one token at a time, each picked from a probability distribution by a rule (S2).
- Most abilities and flaws are decided at the data stage; with the same compute, clean data often beats more data (S3).
- A model chases only the score it's given; if the score differs from the real goal, it finds the loophole (S4).
- Text generation is usually limited by how fast the weights move out of memory, not by compute (S5).

## Where the model project gets to

The model project (M1–M5) is this part's advanced exercise. In each chapter you train or modify a small model yourself:

- **M1 micrograd and the makemore MLP** (S1): start from your own autograd and build a character-level language model, practicing training diagnostics.
- **M2 Tiny GPT, Upgraded to Llama Components** (S2): write a GPT from scratch, then swap in Llama-style components one at a time.
- **M3 Small-model Pretraining and a Mini Scaling Experiment** (S3): plot loss against compute for models of three sizes.
- **M4 SFT → LoRA → DPO → GRPO on a Small Qwen3** (S4): run all four post-training methods in order, comparing each step with the base model.
- **M5 KV Cache, Quantization and a Mini Inference Server** (S5): write a generation loop and a server that supports continuous batching.

Acceptance criteria and compute needs for each step are in the [Model Project](/en/projects/model-thread/#the-five-steps).
