---
title: Part I 模型原理
head:
  - tag: title
    content: LLM 原理入門：從神經網路到推論（Part I）｜Token2Agent
description: Part I 模型原理（S1–S5）由下往上說明 LLM 怎麼運作：神經網路怎麼學、Transformer 怎麼生成文字、預訓練與後訓練各給了模型什麼，以及推論為什麼慢又貴。這是選修的深入路線。
---

Part I 模型原理（S1–S5）回答一個問題：一個 LLM 從訓練到回應一個請求，內部發生了什麼？五章由下往上走：先看神經網路怎麼從錯誤中學習，再看 Transformer 怎麼一個 token 一個 token 生成文字，接著是預訓練與後訓練分別給了模型什麼能力，最後是推論時的速度與成本從哪裡來。

這是**選修的深入路線**。想做 AI 應用或 agent 的人，讀完 [S0 AI 系統概觀](/stages/s00-big-picture/) 後走[模型速成](/guide/app-first/#模型速成)就能直接進入 [Part II 應用基礎](/parts/applications/)；應用各章用到模型概念時，會標出「深入：Sn」，需要時再回來讀。什麼情況值得讀這一段，見[應用路線頁](/guide/app-first/#什麼時候值得讀-part-i)。

:::note[這一段]
**前置**：[S0 AI 系統概觀](/stages/s00-big-picture/)。讀講義主線不要求程式或微積分背景；用到的數學在[數學補給](/guide/math-refresher/)。必做題需要 Python 或 TypeScript 基礎。

**銜接**：→ [Part II 應用基礎](/parts/applications/)（S6–S8）
:::

## 五章各解決什麼問題

| 章 | 解決的問題 | 讀完講義能 |
|---|---|---|
| [S1 神經網路基礎](/stages/s01-neural-networks/) | 模型怎麼「學」 | 說出訓練迴圈的四步各做了什麼，用「倍率相乘」解釋 backprop，並從一條 loss 曲線指出可能的問題 |
| [S2 Transformer 與 decoding](/stages/s02-transformer/) | 文字怎麼變成下一個 token | 畫出文字到下一個 token 的流程，解釋 attention、mask 與 sampling 各做了什麼 |
| [S3 Pretraining 與 scaling](/stages/s03-pretraining/) | base model 的能力從哪來 | 說出一次 pretraining 從準備資料、決定規模到多卡訓練的流程，以及每一步在防什麼問題 |
| [S4 Post-training 與 reasoning](/stages/s04-post-training/) | base model 怎麼變成助手與推理模型 | 用一道例題說明 base、instruct、reasoning model 的回答差在哪，各靠哪一種訓練訊號得到 |
| [S5 推論與 serving](/stages/s05-inference/) | 推論為什麼慢、怎麼加速 | 用範例數字說明一個請求的時間花在 prefill 還是 decode，以及 KV cache、batching 各解決什麼問題 |

## 讀完這一段要記住的事

- 模型會「學」，是因為有個分數衡量它錯多少，再一點點調整參數讓它少錯（S1）。
- 回答是一個 token 一個 token 生成的，每次依規則從機率裡挑一個（S2）。
- 能力和缺陷多半在資料階段就決定；同樣算力下，資料乾淨常比數量多有用（S3）。
- 模型只追求給它的分數；分數和真正目標有落差，它就會鑽漏洞（S4）。
- 生成文字的速度多半卡在從記憶體搬模型的速度，而不是運算能力（S5）。

## 模型專案做到哪裡

模型專案（M1–M5）是這一段的進階題，在每一章親手訓練或改造一個小模型：

- **M1 micrograd 與 makemore MLP**（S1）：從自己的 autograd 出發，做出字元級語言模型，練訓練診斷。
- **M2 tiny GPT，升級成 Llama 元件**（S2）：從零寫 GPT，再逐一換成 Llama 類模型的元件。
- **M3 小模型 pretraining 與迷你 scaling 實驗**（S3）：用三種大小的模型畫出 loss 對 compute 的曲線。
- **M4 Qwen3 小模型的 SFT → LoRA → DPO → GRPO**（S4）：依序做完四種後訓練，每一步都和 base 比較。
- **M5 KV cache、量化與 mini 推論伺服器**（S5）：寫出生成迴圈與支援 continuous batching 的伺服器。

各步驟的驗收標準與算力需求見[模型專案](/projects/model-thread/#五個步驟)。
