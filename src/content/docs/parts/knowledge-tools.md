---
title: Part III 知識與工具
head:
  - tag: title
    content: RAG、MCP 與 Context Engineering 入門（Part III）｜Token2Agent
description: Part III 知識與工具（S9–S11）讓模型讀得到你的資料、能呼叫工具做事，並決定每次呼叫該放什麼進 context。三章各解決什麼問題、兩個安全檢查點，以及筆記助理在這一段長出哪些能力。
---

Part III 知識與工具（S9–S11）處理模型本身做不到的兩件事：讀到它沒學過的資料，以及實際動手做事。[S9 檢索與 RAG](/stages/s09-rag/) 讓模型根據你的文件回答並附上來源；[S10 工具與 MCP](/stages/s10-tools-mcp/) 讓模型能呼叫工具，並用 MCP 把工具接到不同應用；[S11 Context engineering](/stages/s11-context-engineering/) 決定每次呼叫該放哪些內容、各放多少、怎麼排序。

這一段也是安全問題開始出現的地方。系統一旦會讀別人寫的文件、會呼叫有副作用的工具，文件裡藏的文字就可能被當成指令執行。S9 和 S10 各有一個 🔒 安全檢查點。

:::note[這一段]
**前置**：[Part II 應用基礎](/parts/applications/)（S6–S8），特別是 [S8 Evals 方法論](/stages/s08-evals/)：這一段的每個改動都要用它判斷有沒有變好。

**銜接**：→ [Part IV Agent 系統](/parts/agents/)（S12–S15）
:::

## 三章各解決什麼問題

| 章 | 解決的問題 | 讀完講義能 |
|---|---|---|
| [S9 檢索與 RAG](/stages/s09-rag/) 🔒 | 模型怎麼根據你的文件回答 | 手算 cosine similarity、top-k、Recall@k 與 MRR，並判斷一個需求該用 long context、RAG 還是微調 |
| [S10 工具與 MCP](/stages/s10-tools-mcp/) 🔒 | 模型怎麼動手做事 | 畫出一次工具呼叫的來回，說明 MCP 的 host / client / server 各負責哪一段，並為每個工具標出風險等級 |
| [S11 Context engineering](/stages/s11-context-engineering/) | 每次呼叫該放什麼進去 | 列出一次呼叫的 context 有哪幾部分、依什麼順序排，並說出超出預算時先砍哪一塊 |

## 讀完這一段要記住的事

- RAG 答錯時要分開查：是沒找到對的段落，還是找到了卻沒用好（S9）。
- 模型只說要用哪個工具、填什麼參數，真正執行的永遠是程式（S10）。
- 需要人確認的動作，要由程式擋下，不能只靠提示詞（S10）。
- 放越多不一定越好：context 太長會漏看、被干擾，而且不會報錯（S11）。

## 筆記助理在這一段長出什麼

- **S9**：不再每次塞入最近的筆記，而是只放和問題相關的幾段，回答時附上來源。
- **S10**：能搜尋、建立筆記、剪藏網頁和寫信件草稿；寄信前一定先問使用者。
- **S11**：為系統提示詞、工具定義、檢索結果和對話歷史各編預算，並把不變的內容排在前面，用上 prompt caching。

## 系統專案做到哪裡

這一段的三步是 **A9 附引用的 RAG**、**A10 工具組與 MCP server**、**A11 context builder**。A9 和 A10 也包含兩個 🔒 檢查：文件內嵌 injection 的測試，以及工具對外連線的白名單。每一步長出什麼見[系統專案](/projects/system-thread/#每一章長出什麼)。
