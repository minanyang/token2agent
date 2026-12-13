---
title: 關於這個網站
head:
  - tag: title
    content: 關於 Token2Agent：作者與內容怎麼做出來｜Token2Agent
description: Token2Agent 的作者是誰、講義怎麼寫成：AI 協助起草與翻譯的範圍、事實怎麼查核、範例數字怎麼標示，以及發現錯誤時怎麼回報。
sidebar:
  order: 4
---

## 誰寫的？

Token2Agent 由 Min-An Yang（GitHub：minanyang）規劃與維護。作者是軟體工程師，這份路線是把自己學 LLM 應用與 agent 開發時整理的順序、例子與練習寫成講義。網站原始碼與所有修改紀錄都公開在 [GitHub repo](https://github.com/minanyang/token2agent)。

## 內容怎麼做出來？

這份講義大量使用 AI 協助。分工如下：

- **作者負責**：學習路線與章節範圍、每個概念在哪一章首次教、練習的規格與驗收標準，以及審閱並決定最後放上網站的內容。
- **AI 協助**：講義初稿、改寫與英文版翻譯，由 Anthropic 的 Claude 依照 repo 裡的寫作規則（`templates/stage.md`、`templates/translation-en.md`）產出，再由作者修改。repo 的 commit 紀錄會標出 AI 共同撰寫的部分。
- **自動轉換**：簡體中文版由繁體中文原文以 OpenCC 自動轉換。

查核方式：

- 事實、數字與公式都對照有日期的來源，完整清單在[來源清單](/reference/sources/)。API 行為、價格、規範版本這類變動快的說法，會在文中寫出查證日期。
- 2026 年 11 月請外部審閱者讀過一輪，修正了統計、練習規格與部分技術細節。
- 2026 年 12 月依 Google 公開的內容自評問題，對全站做了一次檢查（同樣有 AI 協助），更新過時的內容與引用。

## 為什麼用 AI？

20 章講義、三種語言，加上廠商 API 與規範變動很快，一個人難以單獨寫完並持續更新。AI 讓起草、翻譯與逐條查核跟得上；取捨與最後的判斷由作者負責。

## 讀的時候要知道什麼？

- 各章計算範例裡的 token 數、價格、延遲與資料量，多數是為了說明而設定的假設值，文中會標明「示意」或「假設」，不是實測結果。
- 部分章節的必做題後面附「實測」區塊：在作者的電腦上由 Claude Code 依練習規格寫程式並執行。這些是真實量測，但只代表區塊標示的日期、模型與硬體。
- 引用的外部資料保留原本的日期與限制；有偏向（例如廠商自家文件）的來源，在來源清單裡會註明。

## 發現錯誤怎麼辦？

在 [GitHub issues](https://github.com/minanyang/token2agent/issues) 說明是哪一頁、哪一段，以及你認為正確的內容與來源。小錯字可以直接開 pull request。

講義內容以 CC BY-NC-SA 4.0 授權，詳見頁尾。
