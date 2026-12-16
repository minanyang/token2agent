---
title: Part IV Agent 系統
head:
  - tag: title
    content: AI Agent 教學：Agent loop、記憶、評估與 Multi-agent（Part IV）｜Token2Agent
description: Part IV Agent 系統（S12–S15）從手寫 agent loop 開始，加上跨 session 的記憶、評估整條執行軌跡的方法，再判斷什麼時候值得用 multi-agent。四章各解決什麼問題，以及筆記助理在這一段長出哪些能力。
---

Part IV Agent 系統（S12–S15）處理從「模型回答問題」到「模型自己決定下一步」需要的零件。[S12 Agent loop 與 harness](/stages/s12-agent-harness/) 不用框架，手寫「模型決定、程式執行、結果回填」的迴圈，再加上權限、停止條件與錯誤處理；[S13 Memory 與個人化](/stages/s13-memory/) 讓 agent 跨 session 記得該記的事；[S14 Agent evals、資料與最佳化](/stages/s14-agent-evals/) 同時評估任務結果與整條執行軌跡；[S15 Multi-agent](/stages/s15-multi-agent/) 判斷什麼任務值得拆給多個 agent。

不是每個需求都需要 agent。[S7 Prompt、structured output 與 workflows](/stages/s07-prompting/) 的原則在這裡仍然適用：步驟能事先寫死，就用固定的 workflow；只有下一步必須看情況決定時，才讓模型在迴圈裡選擇。

:::note[這一段]
**前置**：[Part III 知識與工具](/parts/knowledge-tools/)（S9–S11）與 [S8 Evals 方法論](/stages/s08-evals/)。

**銜接**：→ [Part V 產品上線](/parts/production/)（S16–S18）
:::

## 四章各解決什麼問題

| 章 | 解決的問題 | 讀完講義能 |
|---|---|---|
| [S12 Agent loop 與 harness](/stages/s12-agent-harness/) 🔒 | agent 的迴圈怎麼寫才安全可靠 | 手寫一張 agent loop 的 trace 表：每一輪模型決定什麼、harness 做什麼、因為哪個停止條件結束 |
| [S13 Memory 與個人化](/stages/s13-memory/) 🔒 | agent 該記住什麼、怎麼忘 | 把一段對話裡的資訊分到四類記憶（或判斷不記），並指出記憶被汙染的路徑與至少一道防線 |
| [S14 Agent evals、資料與最佳化](/stages/s14-agent-evals/) | 怎麼評估一個每次結果都不同的 agent | 讀一個 benchmark 分數時，說出它可能失準的原因 |
| [S15 Multi-agent](/stages/s15-multi-agent/) | 什麼時候值得用多個 agent | 給定一個需求，說出用單一 agent 和多 agent 各自的理由，並判斷子任務能不能各自平行完成 |

## 讀完這一段要記住的事

- Agent 只是一個迴圈：模型決定下一步，程式執行，直到完成或該停（S12）。
- 高風險動作一定先問人，這由程式強制，不是寫在提示詞裡（S12）。
- 記憶的每一筆都要追得到出處；使用者要求刪除，就要真的不再用到（S13）。
- Agent 每次結果不同，同一題要跑好幾次；分數上升也要在沒參與調整的題目上驗證（S14）。
- 預設一個 agent 就夠；多個 agent 只有在評估上確實贏過一個時才保留（S15）。

## 筆記助理在這一段長出什麼

- **S12**：能自己完成多步驟任務；每個工具在 plan / ask / auto 三種模式下有明確的行為，寄信前一定先問。
- **S13**：記得使用者說過的偏好，例如「回答用條列」，不必每週重講；使用者可以要求刪除。
- **S14**：同一題跑多次、先看結果再看軌跡，找出最常壞在哪一步。
- **S15**：像分查三個城市這種互不依賴的工作，試著拆給多個 agent，並和一個 agent 比較品質與 token 成本。

## 系統專案做到哪裡

這一段的四步是 **A12 手寫 harness**、**A13 分層記憶**、**A14 agent evals 與最佳化**、**A15 multi-agent 實驗**。A13 包含 🔒 memory poisoning 的測試；A15 的 multi-agent 設計只有在評估上勝過單一 agent 才保留。每一步長出什麼見[系統專案](/projects/system-thread/#每一章長出什麼)。
