---
title: Part II 應用基礎
head:
  - tag: title
    content: LLM 應用開發入門：API、Prompt 與 Evals（Part II）｜Token2Agent
description: Part II 應用基礎（S6–S8）把一次 LLM API 呼叫做成穩定、可測試的功能，再用 evals 判斷改動是不是真的變好。三章各解決什麼問題、讀完能做什麼，以及筆記助理在這一段長出哪些能力。
---

Part II 應用基礎（S6–S8）處理兩件事：把 LLM 可靠地接進程式，並且量得出好壞。[S6 LLM API 與應用基本功](/stages/s06-llm-api/) 讓呼叫能串流、取消、正確重試，並記下每次的成本；[S7 Prompt、structured output 與 workflows](/stages/s07-prompting/) 讓輸出符合固定格式，用固定步驟組出可靠的功能；[S8 Evals 方法論](/stages/s08-evals/) 判斷改了 prompt 或換了模型之後，系統是不是真的變好。

很多需求做到這一段就能完成。後面每一章也都建立在這三章上：RAG、工具與 agent 的改動，都要用 S8 的方法判斷值不值得。

:::note[這一段]
**前置**：[S0 AI 系統概觀](/stages/s00-big-picture/)與[模型速成](/guide/app-first/#模型速成)；不需要先讀 [Part I 模型原理](/parts/models/)（S1–S5）。

**銜接**：→ [Part III 知識與工具](/parts/knowledge-tools/)（S9–S11）
:::

## 三章各解決什麼問題

| 章 | 解決的問題 | 讀完講義能 |
|---|---|---|
| [S6 LLM API 與應用基本功](/stages/s06-llm-api/) | 怎麼把模型可靠地接進程式 | 說明多輪對話的成本為什麼會累加、哪些錯誤該重試，以及怎麼用 idempotency key 避免重複執行副作用 |
| [S7 Prompt、structured output 與 workflows](/stages/s07-prompting/) | 怎麼拿到穩定、可解析的輸出 | 把需求寫成「系統提示詞 + 使用者訊息」加一份 JSON schema，並從五種 workflow 中選出合適的一種 |
| [S8 Evals 方法論](/stages/s08-evals/) | 怎麼知道系統真的變好了 | 從「人工 vs judge」對照表算出 TPR、TNR，並手算通過率的 95% 信賴區間 |

## 讀完這一段要記住的事

- 模型不記得上一輪；在 S6 的無狀態呼叫方式下，每次都要帶上先前的對話，所以聊越久越貴。
- 讓模型照固定欄位輸出後，程式仍要檢查；格式對不代表內容對（S7）。
- 步驟能事先寫死，就不需要 agent；先用固定流程把事情做穩（S7）。
- 分數會因題目不同而晃動，兩版差距要大過這個晃動才算真的變好（S8）。

## 筆記助理在這一段長出什麼

全站以筆記助理為例：它保存使用者的 Markdown 筆記，能回答關於筆記的問題、搜尋筆記、建立新筆記。

- **S6**：能串流回答、中途取消，遇到 429 / 5xx 會正確重試；每次呼叫都記下 token 數、成本與延遲。
- **S7**：把指示和筆記內容分開寫，用 JSON schema 拿到固定欄位的輸出；prompt 有版本號。
- **S8**：從它的真實紀錄歸納出有計數的失敗分類，再為每種失敗寫出過或不過的檢查。

## 系統專案做到哪裡

系統專案從這一段開始：在 S6 選一個你在意的應用，之後每一章為它增加一種能力。這一段的三步是 **A6 串流聊天與 trace**、**A7 structured output 與 workflow**、**A8 錯誤分析與 golden set**。系統專案屬於進階題，只做各章必做題也能讀完整條路線；每一步長出什麼見[系統專案](/projects/system-thread/#每一章長出什麼)。
