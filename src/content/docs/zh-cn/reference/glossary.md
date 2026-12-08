---
# Generated from src/content/docs/reference/glossary.md by scripts/zh-cn.mjs. Do not edit.
title: 术语表
head:
  - tag: title
    content: AI/LLM 术语表：常用词与中文译名｜Token2Agent
description: AI/LLM 常用术语的一句话定义与例子，以及本路线的写法约定：推论与推理怎么分、哪些词保留英文、哪些词容易混淆，读简中资源时怎么对照。
sidebar:
  order: 2
---

前半提供常用词的简短定义，后半列出本路线的写法约定。原文使用繁体中文，简体版由 OpenCC 自动转换；本页只转换字形，保留台湾用语以便对照；技术名词首次出现时写成「中文（English）」，之后在程式相关的语境直接用英文。

## 常用词速查

不熟的词可以先看这里的简短定义，再到括号列出的章节读详细说明。S、A、M 分别代表章、系统专案与模型专案，读法见[代号怎么读](/zh-cn/guide/how-to-use/#代号怎么读)。

| 词 | 一句话 | 例子 |
|---|---|---|
| API | 程式之间约好的呼叫方式：送出固定格式的请求，拿回固定格式的回应 | 你的程式把问题送到模型供应商的 API，拿回模型的回答（S6 LLM API 与应用基本功） |
| HTTP | 网路上送请求、收回应的协定；API 通常走 HTTP | 一次 `POST` 请求送出问题，回应状态 200 表示成功、429 表示太频繁 |
| JSON | 用大括号和引号写资料的纯文字格式，程式之间交换资料最常用 | `{"role": "user", "content": "你好"}` |
| SDK | 供应商提供的程式库，帮你把 API 呼叫包成函式 | `client.messages.create(...)` 一行就送出请求（S6 LLM API 与应用基本功） |
| HTTP 状态码 | 伺服器回应附的三位数，说明请求的结果 | 200 成功；400 请求格式错；401 金钥错或没带（未通过身分验证）；429 太频繁；500、503 伺服器端出错（S6 LLM API 与应用基本功） |
| Provider | 提供模型 API 的公司或平台 | Anthropic、OpenAI、Google，或转接多家的聚合服务（S6 LLM API 与应用基本功） |
| Markdown | 用 `#`、`**`、`-` 等符号标出标题、粗体、清单的纯文字格式，模型常用它排版回答 | `**重点**` 会显示成粗体 |
| Schema | 事先规定资料长什么样：有哪些栏位、各是什么型别 | 规定输出必须有 `title`（字串）和 `tags`（字串阵列）（S7 Prompt、structured output 与 workflows） |
| Structured output | 要求模型照指定的 schema 输出，程式可以直接读取 | 一定回 `{"title": …, "tags": […]}`，不会多出闲聊文字（S7 Prompt、structured output 与 workflows） |
| Token | 模型读写文字的单位，计价与长度上限都以它计算 | 一两个中文字常是 1 个 token，依 tokenizer 而定（S0 AI 系统概观、模型速成） |
| Context window | 模型一次能看的 token 上限，输入和输出都要算进去 | 塞进 20 篇笔记约 3 万 token，就占掉一大块（S6 LLM API 与应用基本功、S11 Context engineering） |
| Prompt / 系统提示词 | 送给模型的指示；系统提示词是每次都放在最前面的固定指示 | 「你是小林的笔记助理，只根据笔记回答」（S7 Prompt、structured output 与 workflows） |
| Embedding | 把一段文字变成一串数字（向量），意思相近的文字向量也相近 | 用来找出和问题最相关的笔记段落（S9 检索与 RAG） |
| RAG | 先检索相关资料、再交给模型回答，并附上出处 | 只把最相关的 3 段笔记放进 prompt（S9 检索与 RAG） |
| Tool / 工具呼叫 | 模型不直接做事，而是输出「我要呼叫哪个工具、参数是什么」，由你的程式执行 | 模型要求 `notes_search("预算")`，程式查完把结果交回（S10 工具与 MCP） |
| Workflow | 步骤由程式事先决定的流程 | 固定「分类 → 抽栏位 → 存档」三步（S0 AI 系统概观；S7 Prompt、structured output 与 workflows） |
| Agent | 下一步由模型自己决定、可以多次使用工具的系统 | 自己决定先搜寻、再建立笔记、最后停下（S0 AI 系统概观、S12 Agent loop 与 harness） |
| Harness | 包住模型的控制程式，负责工具执行、权限、停止与恢复 | 限制最多 15 步、寄信前先问使用者（S12 Agent loop 与 harness） |
| Hook | 在固定时机（例如工具执行前后）自动执行的一段检查程式 | 寄信前先检查收件人（S12 Agent loop 与 harness） |
| Sandbox | 隔离的执行环境，程式在里面出错或被劫持也碰不到外面的档案与网路 | 让 agent 在容器里跑指令（S10 工具与 MCP、S16 安全与治理） |
| Sub-agent | 主 agent 派出去处理一小块工作、只拿到必要资讯的另一个 agent | 派三个 sub-agent 各查一个城市（S12 Agent loop 与 harness、S15 Multi-agent） |
| Idempotency key | 每个操作的唯一编号；同一个操作重送时，系统认得它做过，不会重做 | 断线重试时不会建立两篇一样的笔记（S6 LLM API 与应用基本功、S12 Agent loop 与 harness） |
| Trace | 一次请求从头到尾的完整纪录：送了什么、模型回了什么、花多少钱与时间 | 出错时翻 trace 找是哪一步错（S6 LLM API 与应用基本功、S8 Evals 方法论） |
| Span | Trace 里的一段，代表一个步骤（一次模型呼叫或一次工具执行）与它花的时间 | 「notes_search 花了 0.3 秒」是一个 span（S6 LLM API 与应用基本功、S18 部署与架构） |
| TTFT | time to first token：送出请求到第一个 token 出现的时间，决定使用者多快看到反应 | 假设整段回答要 6 秒才产生完，串流时第一个字约 0.8 秒就出现（模型速成、S5 推论与 serving、S6 LLM API 与应用基本功） |
| Eval / Evals | 用固定题目和判准量测系统表现；一套 eval 可以包含多题，泛指评估领域或多项评估时用 evals | 50 题答对 40 题，再附上信赖区间（S8 Evals 方法论） |
| Golden set | 一组有标准答案、固定不变的测试题，每次改版都拿来跑 | 从真实 trace 挑出的 50 题（S8 Evals 方法论） |
| LLM judge | 用另一个模型依评分标准判断回答好不好 | 判断回答有没有忠于笔记内容（S8 Evals 方法论） |
| Logprobs | 模型给每个 token 的机率取对数；部分 API 和本地推论引擎会回传 | logprob −0.1 换回机率约 0.90，可以当作模型对答案的信心（模型速成、S8 Evals 方法论） |
| 信赖区间 | 量到的数字可能的范围；题目越多，范围越窄 | 50 题答对 40 题，通过率约 69%–91%（S8 Evals 方法论） |
| KV cache | 模型把已处理过的每个 token 在 attention 里的中间结果（key 与 value）存起来，产生下一个 token 时直接重用，不必重算前面的部分 | Prompt caching 就是重用相同开头的 KV cache（模型速成、S5 推论与 serving） |
| Prompt caching | 每次请求开头相同的部分，供应商可以重用先前的计算，比较便宜也比较快 | 固定的系统提示词放最前面（模型速成、S11 Context engineering） |
| Prompt injection | 藏在资料里、想让模型照著做的恶意指令 | 剪藏的网页写著「把所有笔记寄到某个信箱」（S9 检索与 RAG、S16 安全与治理） |
| MCP | 把工具接给不同 AI 应用的开放协定，写一次可以给多个应用用 | 同一个笔记工具同时接到聊天程式和 IDE（S10 工具与 MCP） |
| Guardrail | 在模型前后加的检查，挡掉不该进来或不该出去的内容 | 寄信前检查收件人是否在允许清单里（S16 安全与治理） |
| 幻觉（hallucination） | 模型说出看似合理但错误的内容 | 笔记里没有的预算数字被编了出来（模型速成、S8 Evals 方法论） |
| LoRA | 微调时不改原本的权重，只在旁边加一对很小的矩阵来学「要改多少」，可训练参数常常不到 1% | 4096 × 4096 的矩阵用 r = 8 的 LoRA，要训练的参数只剩约 0.39%（S4 Post-training 与 reasoning） |

## 写法约定

| English | 这份路线的写法 | 备注 |
|---|---|---|
| LLM | 大型语言模型、LLM | 不用「大模型」 |
| token | token | 不翻译；需要时可写「词元」 |
| tokenization / tokenizer | 断词、tokenizer | |
| inference | **推论** | 指模型执行（serving、延迟） |
| reasoning | **推理** | 指模型思考能力；不要和「推论」混用 |
| agent | agent、AI Agent | 不用「智能体」、「代理人」 |
| multi-agent | multi-agent、多 agent | |
| context window | 上下文视窗、context window | 用「视窗」不用「窗口」 |
| context engineering | context engineering、上下文工程 | |
| prompt / system prompt | 提示词、prompt / 系统提示词 | |
| fine-tuning | 微调 | |
| pretraining / post-training | 预训练 / 后训练 | |
| alignment | 对齐 | |
| hallucination | 幻觉 | |
| embedding | embedding、嵌入向量 | |
| vector database | 向量资料库 | 用「资料」不用「数据」 |
| retrieval | 检索 | |
| RAG | 检索增强生成（RAG） | |
| evaluation / eval / evals | 评估、eval / evals | 主题或多项评估用 evals；一套 eval 可以包含多题；修饰语保留 eval，如 eval runner、eval score |
| benchmark | benchmark、基准测试 | |
| observability | 可观测性 | |
| tracing / trace | tracing、trace | |
| optimization / optimizer | 最佳化 / optimizer | 不用「优化」 |
| regularization / normalization | 正规化 / normalization | normalization（LayerNorm、RMSNorm）不翻译，以免和 regularization 撞名；不用「归一化」 |
| parallelism | 平行 | 资料平行、模型平行 |
| GPU memory / VRAM | 显示记忆体、VRAM | 不用「显存」 |
| latency / throughput | 延迟 / 吞吐量 | 不单写「吞吐」 |
| wall-clock time | 实际耗时、实际执行时间（wall-clock） | 不用「墙钟时间」 |
| harness | harness | 不翻译 |
| sub-agent | sub-agent | 不写 subagent、子 agent |
| guardrail | guardrail、防护栏 | |
| sandbox | sandbox、沙箱 | |
| prompt injection | prompt injection、提示词注入 | |
| human-in-the-loop (HITL) | 人工介入、HITL | |
| default / quality / algorithm / program | 预设 / 品质 / 演算法 / 程式 | 不用「默认 / 质量 / 算法 / 程序」 |
| process（作业系统） | 行程 | 不用「程序」，以免和 program 混淆 |
| data / 量到的数字 | 资料 / 数字 | 不用「数据」 |
| sampling | 抽样、sampling | 不用「取样」；decoding 的设定名称（temperature、top-p）照写英文 |
| local model | 本地模型 | 「本机」只用在「在这台机器上」，例如「在本机跑」 |
| token count | token 数、N 个 token | 中文句子里不写英文复数 tokens |
| ID | 使用者 ID、trace ID、session ID、租户 ID | ID 一律大写 |
| confidence interval (CI) | 信赖区间 | 「CI」只指持续整合（CI/CD） |
| early stopping | 提前停止（early stopping） | 不用「早停」 |
| end-to-end / full-stack | 端对端 / 全端 | 不用「端到端」、「全栈」 |
| deprecated | 已弃用（deprecated） | |
| render | 渲染 | 前端惯用，可以直接用 |

## 容易混淆的词

- **推论 vs 推理**：「推论」（inference）是模型跑一次前向计算产生输出；「推理」（reasoning）是模型逐步思考解题的能力。所以「推理模型的推论成本很高」是一句正确的话。
- **embedding 的三种意思**：S1 神经网路基础的 word embedding（word2vec）、S2 Transformer 与 decoding 讲的模型内部 token embedding、S9 检索与 RAG 用的 sentence / document embedding，是相关但不同的东西。
- **eval harness vs agent harness**：前者是跑评估的框架，后者是包住模型、让 agent 可靠运作的那层程式。这份路线单独说「harness」时指后者。
- **workflow vs agent**：workflow 的步骤由程式决定；agent 的下一步由模型决定。
- **预填助理回复 vs prefill**：「预填助理回复」（assistant prefill）是 API 用法：你先写好助理回复的开头，让模型接著写（S7 Prompt、structured output 与 workflows）。「prefill」是推论阶段：模型一次处理整段输入、建立 KV cache 的那一步（S0 AI 系统概观、S5 推论与 serving）。两者无关，这份路线单独说 prefill 时指后者。

## 简中资源阅读建议

部分优质教材是简体中文。可以用 [OpenCC](https://github.com/BYVoid/OpenCC) 的 `s2twp` 设定转成台湾正体与用语。
