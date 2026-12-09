---
# Generated from src/content/docs/about.md by scripts/zh-cn.mjs. Do not edit.
title: 关于这个网站
head:
  - tag: title
    content: 关于 Token2Agent：作者与内容怎么做出来｜Token2Agent
description: Token2Agent 的作者是谁、讲义怎么写成：AI 协助起草与翻译的范围、事实怎么查核、示例数字怎么标示，以及发现错误时怎么回报。
sidebar:
  order: 4
---

## 谁写的？

Token2Agent 由 Min-An Yang（GitHub：minanyang）规划与维护。作者是软件工程师，这份路线是把自己学 LLM 应用与 agent 开发时整理的顺序、例子与练习写成讲义。网站源代码与所有修改记录都公开在 [GitHub repo](https://github.com/minanyang/token2agent)。

## 内容怎么做出来？

这份讲义大量使用 AI 协助。分工如下：

- **作者负责**：学习路线与章节范围、每个概念在哪一章首次教、练习的规格与验收标准，以及审阅并决定最后放上网站的内容。
- **AI 协助**：讲义初稿、改写与英文版翻译，由 Anthropic 的 Claude 依照 repo 里的写作规则（`templates/stage.md`、`templates/translation-en.md`）产出，再由作者修改。repo 的 commit 记录会标出 AI 共同撰写的部分。
- **自动转换**：简体中文版由繁体中文原文以 OpenCC 自动转换。

查核方式：

- 事实、数字与公式都对照有日期的来源，完整清单在[来源清单](/zh-cn/reference/sources/)。API 行为、价格、规范版本这类变动快的说法，会在文中写出查证日期。
- 2026 年 11 月请外部审阅者读过一轮，修正了统计、练习规格与部分技术细节。
- 2026 年 12 月依 Google 公开的内容自评问题，对全站做了一次检查（同样有 AI 协助），更新过时的内容与引用。

## 为什么用 AI？

20 章讲义、三种语言，加上厂商 API 与规范变动很快，一个人难以单独写完并持续更新。AI 让起草、翻译与逐条查核跟得上；取舍与最后的判断由作者负责。

## 读的时候要知道什么？

- 各章计算示例里的 token 数、价格、延迟与数据量，多数是为了说明而设置的假设值，文中会标明「示意」或「假设」，不是实测结果。
- 部分章节的必做题后面附「实测」区块：在作者的电脑上由 Claude Code 依练习规格写程序并执行，作者检查结果。这些是真实测量，但只代表区块标示的日期、模型与硬件。
- 引用的外部数据保留原本的日期与限制；有偏向（例如厂商自家文档）的来源，在来源清单里会注明。

## 发现错误怎么办？

在 [GitHub issues](https://github.com/minanyang/token2agent/issues) 说明是哪一页、哪一段，以及你认为正确的内容与来源。小错字可以直接开 pull request。

讲义内容以 CC BY-NC-SA 4.0 授权，详见页脚。
