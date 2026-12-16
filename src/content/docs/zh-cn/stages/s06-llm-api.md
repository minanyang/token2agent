---
# Generated from src/content/docs/stages/s06-llm-api.md by scripts/zh-cn.mjs. Do not edit.
title: S6 LLM API 与应用基本功
head:
  - tag: title
    content: LLM API 教学：流式、重试与成本（S6）｜Token2Agent
description: LLM API 接入教学：messages 结构与计价、流式与取消、429／5xx 怎么重试、同一份程序切换云端与本地模型，以及记录成本、tracing 与不打真实 API 的测试。
sidebar:
  order: 6
  label: S6 LLM API 与应用基本功
prev:
  link: /zh-cn/guide/app-first/
  label: 应用路线与模型速成
---

:::note[这一章]
**前置**：[S0 AI 系统概观](/zh-cn/stages/s00-big-picture/)；模型知识见 [模型速成](/zh-cn/guide/app-first/#模型速成)（token、next-token 与 sampling、context window、成本与延迟；深入：[S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)、[S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)、[S5 推论与 serving](/zh-cn/stages/s05-inference/)）

**衔接**：→ [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)、[S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/)（完整前端）
:::

:::tip[理解路线重点]
- 模型不记得上一轮；在本章的无状态调用方式下，笔记助理要带上先前的对话，所以聊越久越贵。
- 出错时先分清能不能重试；创建笔记这类动作还要防止重复执行。
- 输出每次可能不同，所以测试只检查性质，不比对模型的原文。
:::

## 在做什么

这一章说明怎么把模型可靠地接进程序，包括 API 调用的结构与成本、流式与取消、错误与重试、各家 SDK 的差异、本地模型、推理模型的用法，以及怎么记录和测试输出会变动的程序。这些功能会支撑后面的系统。S8 Evals 方法论需要 trace 做错误分析，S12 Agent loop 与 harness 需要可靠的重试与取消，S18 部署与架构则需要每次调用的 token 记录来管控成本。

:::note[按问题找内容]
- 遇到 429 或 5xx 该不该重试？看[退避、jitter 与哪些错误可以重试](#-出错时该不该重试)。
- 怎么让回答边产生边显示、中途取消？看[流式（SSE）与取消](#-怎么让回答边产生边显示)。
- 云端和本地模型（Ollama）能共用同一套程序吗？看[换 provider 不重写](#-怎么换-provider-不重写)与[什么时候用本地模型](#-什么时候用本地模型)。
- 输出每次都不一样，怎么写测试？看[每次调用要记录的字段](#-每次调用要记下什么)与[测试会变动的输出](#-输出会变怎么测试)。
:::

## 学完能

- 能说明为什么多轮对话的成本会累加、哪些错误该重试，以及怎么用 idempotency key 避免重复执行副作用。（讲义与自我检查）
- 说出一次 API 调用的 messages 结构，并从回应的 usage 字段算出这次调用花了多少钱。（讲义与自我检查；必做实际判断一次）
- 写出支持流式输出、能取消、遇到 429 / 5xx 会正确重试的调用层。（必做）
- 用同一份程序切换云端 API 与本地模型，并说出两者的取舍。（必做）
- 为每次调用记录 token 数、成本、延迟。（必做用 JSONL log；OpenTelemetry trace 在进阶）
- 用 record / replay 写出不打真实 API、每次结果都一样的测试。（必做）

## 讲义

整章以**笔记助理**为例。小林的用户 ID 是 `u_017`，有大约 200 篇 Markdown 笔记。他问：「我上周对 X 项目记了什么？」第一版把最近 20 篇笔记全文放进系统提示词；为了估算成本，假设这些内容让每次请求有约 3 万个输入 token。之后在 S9 检索与 RAG 再减少用量。

程序要把笔记和问题组成 API 请求，把回答逐字流式输出到画面，遇到错误时重试，并记录 token 用量、费用和延迟。下面会依次说明请求与成本计算、流式与停止、重试、provider 与本地模型切换、推理模型，以及记录与测试。

### ★ 一次 API 调用长什么样？

一次调用就是送出「系统提示词 + 一串有角色的消息」，拿回一段输出和一份 token 用量；费用用这份用量算。

动手跑这一章的例子前，需要：

- 基本的 Python（或 TypeScript）：会写函数、读 dict / 对象。
- 会安装库：例如 `pip install anthropic` 或 `npm install @anthropic-ai/sdk`。
- 会设置环境变量：API 密钥放在环境变量（例如 `ANTHROPIC_API_KEY`），不写进代码。
- 知道 HTTP 与 JSON 是什么：一次 API 调用就是一个 HTTP 请求，送出与收回的内容都是 JSON。

（不熟的话先看[术语表](/zh-cn/reference/glossary/)）

不写程序的读者可以略过 Python／TypeScript 代码；prompt、笔记与 JSON 示例请照常读。

以 Anthropic 的格式为例，笔记助理的一次调用大致长这样（为了让数字好算，这个例子只放 2 篇笔记）：

```json
{
  "model": "…",
  "system": "你是笔记助理，只根据下面的笔记回答。<notes>…2 篇笔记…</notes>",
  "messages": [
    { "role": "user", "content": "我上周对 X 项目记了什么？" }
  ],
  "max_tokens": 500
}
```

消息有**角色**（role）：`user` 是用户说的话，`assistant` 是模型过去的回答；放全域指示的**系统提示词**（system prompt）各家放法不同，这里是顶层的 `system` 参数。每则消息的内容可以是多个区块：文字、图片、工具调用、工具结果。`max_tokens` 是这次最多输出多少 token。

用官方 Python SDK 写，最小的一次调用是：

```python
import anthropic

client = anthropic.Anthropic()  # 从环境变量 ANTHROPIC_API_KEY 读密钥
MODEL = "……"                     # 填入官方文档列出的模型名称

response = client.messages.create(
    model=MODEL,
    max_tokens=1024,
    system="你是小林的笔记助理。只根据下面的笔记回答；笔记里没有就说不知道。\n<notes>……</notes>",
    messages=[{"role": "user", "content": "上次设计团队会议的预算上限是多少？"}],
)

print(response.content[0].text)                   # 模型的回答
print(response.stop_reason)                       # 例如 "end_turn"
print(response.usage.input_tokens, response.usage.output_tokens)
```

TypeScript SDK（`@anthropic-ai/sdk`）的形状相同；OpenAI 的 SDK 字段名称不同（见下方〈[怎么换 provider 不重写？](#-怎么换-provider-不重写)〉）。这只是最小的调用，必做题会再加上流式、重试与记录。

回应除了文字，还有一个 `usage` 字段，例如 `{"input_tokens": 2000, "output_tokens": 300}`。计价以 token 为单位（token 是什么见[模型速成〈Token 与分词〉](/zh-cn/guide/app-first/#token-与分词)；深入：[S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)），**输入和输出分开计价**，输出通常贵好几倍：

```
成本 = 输入 token 数 × 输入单价 + 输出 token 数 × 输出单价（+ 缓存读写，→ S11）
```

用示意单价（输入每百万 token 3 美元、输出每百万 token 15 美元）算这次：2,000 × 3 / 1,000,000 + 300 × 15 / 1,000,000 = 0.006 + 0.0045 = **0.0105 美元**。如果第一版放 20 篇笔记、假设输入共 3 万 token，光输入就要 30,000 × 3 / 1,000,000 = 0.09 美元。实际 token 数不要自己估，直接读 `usage`：各家 tokenizer 不同，同一段中文在两家模型上的 token 数可能差很多。

模型不会记得上一轮。在本章使用的**无状态** API 调用方式下，应用程序要自行带上需要的历史：系统提示词、过去的用户与助理消息、工具结果。假设每轮保留完整历史，而且仍只放 2 篇笔记：笔记加系统提示词 1,800 token、每个问题 200 token、每个回答 300 token。第 1 轮输入 2,000 token，第 2 轮要带上第 1 轮的问答，变成 2,500，之后每轮多 500，第 10 轮是 6,500。10 轮的输入合计 42,500 token，是「每轮都只送 2,000」的两倍多。降低方法有两类：让不变的开头命中 prompt caching（→ [S11 Context engineering](/zh-cn/stages/s11-context-engineering/)），以及截断或摘要旧对话（→ S11 的工具结果预算、[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) 的 compaction）。

**Batch API** 让你一次送出大量请求、异步取回结果（通常在 24 小时内），价格大约是实时调用的一半。适合不急的工作，例如替一千篇笔记产生摘要，或跑 eval（→ S8 Evals 方法论）。

<details class="deep">
<summary>深入一点：各家的消息格式差异与服务器端对话状态</summary>

- **系统提示词放哪**：Anthropic 用顶层的 `system` 参数；OpenAI 把它当成一种消息（`system` 或 `developer` 角色），Responses API 也可以用 `instructions` 参数。
- **服务器端对话状态**：有些 API 提供选用的服务器端状态，例如 OpenAI Responses API 的 `previous_response_id`，让你不必自己重送历史。但模型每次仍要读完整段历史，计价时也照样算这些输入 token，所以上面的累加成本不会消失。

</details>

### ★ 怎么让回答边产生边显示？

流式让用户在模型还在产生时就看到第一个字；用户按「停止」时，要真的切断连接。

笔记助理的回答有 300 token，假设整段要 6 秒才产生完。不流式，画面空白 6 秒；流式的话，第一个字大约在 0.8 秒出现，之后一路长出来。体感延迟取决于 **TTFT**（time to first token，第一个 token 出现前的时间；见[模型速成〈成本与延迟的基本功〉](/zh-cn/guide/app-first/#成本与延迟的基本功)，深入：[S5 推论与 serving](/zh-cn/stages/s05-inference/)），而不是总延迟。

大多数 API 用 **SSE**（Server-Sent Events）：一个不关闭的 HTTP 回应，内容是一行行的 `event:` 与 `data:`，每个事件带一小段文字：

```
event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"上周"}}
```

程序逐行读、把每段文字接起来显示。最后一个事件之前，通常会有一个带最终 `usage` 的事件，成本要从那里算。Anthropic 默认就会送；OpenAI Chat Completions 要在请求里加 `stream_options: {"include_usage": true}` 才会送。

用官方 SDK 就不必自己解析 SSE。把上面最小调用的 `messages.create` 换成官方 Python SDK 的 `messages.stream`，就能边收边印：

```python
with client.messages.stream(
    model=MODEL,
    max_tokens=1024,
    system="你是小林的笔记助理。只根据下面的笔记回答；笔记里没有就说不知道。\n<notes>……</notes>",
    messages=[{"role": "user", "content": "上次设计团队会议的预算上限是多少？"}],
) as stream:
    for text in stream.text_stream:          # 每收到一段文字就印出来
        print(text, end="", flush=True)
    final = stream.get_final_message()       # 流式结束后组好的完整回应

print()
print(final.stop_reason, final.usage.input_tokens, final.usage.output_tokens)
```

`text_stream` 只给文字片段；`get_final_message()` 返回和非流式调用相同形状的回应，`usage` 从这里读。TypeScript SDK 的对应写法是 `client.messages.stream({...})`，用 `for await` 逐一读事件、取出 `text_delta` 的文字，最后 `await stream.finalMessage()` 取完整回应。

两个常见的坑：

- **流式中途出错**：HTTP 已经回 200 之后，错误可能以一个 `error` 事件出现在流式中间。程序不能只看状态码。
- **Partial JSON**：工具调用的参数（→ [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)、[S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/)）是一段 JSON，流式时被切成碎片，中途的碎片不是合法 JSON。不是等这个区块结束再解析，就是用能解析不完整 JSON 的 parser 做渐进显示。

停止更新画面后，服务器上的模型仍会继续生成、计费。要取消生成，需要中断连接。JS 用 `AbortController`，Python 则取消 task 或关闭 response。已产生的 token 通常仍会计费，越早取消越省。

<details class="deep">
<summary>准备动手做：事件顺序与浏览器端的限制</summary>

- **Anthropic 的事件顺序**大致是 `message_start` → 每个内容区块的 `content_block_start` / `content_block_delta` / `content_block_stop` → `message_delta`（含最终 usage）→ `message_stop`。工具参数的碎片是 `input_json_delta`。
- **浏览器端**：原生的 `EventSource` 只能发 GET，LLM 请求通常是 POST，所以前端多半用 `fetch` 加 `ReadableStream` 自己解析，或交给 SDK。Python client（httpx、官方 SDK）没有这个限制，直接逐行读 response 即可。
- **量 TTFT**：从送出请求开始计时，到收到第一个「文字」chunk 为止，不是收到第一个任意事件（`message_start` 不带文字）。

</details>

### ★ 出错时该不该重试？

有些错误等一下就会好，有些重试一百次也一样；先分类，再决定重试、等多久、何时放弃。

**可以重试的**：429（rate limit，请求太频繁）、500、502、503、504、529（Anthropic 的 overloaded）、网络中断、超时。**不该重试的**：400（请求格式错）、401 / 403（密钥或权限）、413（请求太大）。

重试前要等，而且越等越久：**指数退避**（exponential backoff）加上**随机抖动**（jitter）。抖动是为了避免所有 client 在同一刻重试，把刚恢复的服务又打垮。回应带 `retry-after` header 就照它等。重试要有上限。

笔记助理的调用层设成最多重试 3 次、基准等待 1 秒：

| 情况 | 尝试过程 | 结果 |
|---|---|---|
| 429，带 `retry-after: 2` | 第 1 次 429 → 等 2 秒 → 第 2 次成功 | 共 2 次尝试 |
| 连续 500 | 第 1 次 → 等待（上限约 1 秒）→ 第 2 次 → 等待（上限约 2 秒）→ 第 3 次 → 等待（上限约 4 秒）→ 第 4 次 | 4 次都失败才报错 |
| 400 | 第 1 次 | 不重试，直接报错 |

实际等待时间会从 0 到上限之间随机挑选，这就是抖动，公式见下方展开区块。官方 SDK 通常已内置重试；自行实践时，先关掉 SDK 的重试，避免两层重复执行。

**超时**至少分两种：连接超时，以及流式中「两个 chunk 之间」的闲置超时。对流式请求设一个很短的总超时（例如 30 秒），会把正常但很长的回答也砍掉；闲置超时（例如 10 秒没有新 chunk）才抓得到真正卡住的连接。

单纯重试 LLM 调用，可能只是多付一次钱；但创建笔记这类动作有副作用（→ S10 工具与 MCP）。如果服务器已建好笔记，回应却在网络上中断，重试就会再建一篇。

每个动作要有 **idempotency key**（幂等键，例如对话 ID 加工具调用 ID）。执行前先查是否做过，做过就返回上次的结果。S12 Agent loop 与 harness 的 agent 也需要这个机制。

<details class="deep">
<summary>准备动手做：退避公式、SDK 默认与不会恢复的 429</summary>

- **退避公式**：第 n 次重试（n 从 0 起）的等待上限是 `min(上限, 基准 × 2^n)`；常见的 full jitter 是在 0 到这个上限之间随机取一个值。有 `retry-after` 时以它为准。
- **SDK 默认**：Anthropic SDK 默认重试 2 次。测自己的重试逻辑前，先把它关掉（例如 `maxRetries: 0`），否则你测到的是 SDK 的行为。
- **不会自己恢复的 429**：Anthropic 用量层级（usage tier）的每月上限造成的 429 没有 `retry-after`，会一直失败到额度恢复；你自己设的组织或 workspace 消费上限则回 400。所以没有 `retry-after`、又连续失败的 429，要停止重试并发出警示。

</details>

### ★ 怎么换 provider 不重写？

各家 API 很像但不一样；在自己的程序里包一层很薄的接口，把差异关在里面。

可选的工具有三类。**官方 SDK**（Anthropic、OpenAI）提供类型、内置重试、流式 helper，最快支持各家新功能。**Vercel AI SDK**（TypeScript）用统一接口接多家 provider，还附前端的聊天 hooks，对前端工程师最顺手。**LiteLLM**（Python）用 OpenAI 的格式调用上百种模型，也可以自架成 gateway，集中做重试、fallback 与用量记录。

笔记助理的做法：定义一个 `callLLM(messages) → { 文字, 工具调用, usage }`，provider、模型名称、base URL、密钥都从配置文件读。换 provider 或换成本地模型，只改设置，其他程序不动。

「OpenAI 兼容」不等于完全相同。Ollama、llama.cpp server、vLLM 都提供 OpenAI 兼容 API，但细节可能不同：

- 系统提示词放哪、工具调用的格式
- 停止原因的名称：Anthropic 正常结束是 `end_turn`、达到上限是 `max_tokens`；OpenAI Chat Completions 是 `stop` 与 `length`
- usage 的字段名称：Anthropic 是 `input_tokens` / `output_tokens`，OpenAI Chat Completions 是 `prompt_tokens` / `completion_tokens`
- 推理相关的参数，以及某些参数是否支持

所以那层界面要负责把这些转成你自己的格式，并在 log 或 trace 里保留原始回应，出问题时才查得到。

### ★ 什么时候用本地模型？

本地模型跑在你自己的机器上：免费、数据不离开，但质量、context 长度和工具调用的稳定度通常比不上前沿模型。

三种常见跑法：**Ollama** 最容易上手，一行指令下载并执行模型，提供 OpenAI 兼容 API。**llama.cpp** 是底层引擎，执行量化后的 GGUF 模型（GGUF 是 llama.cpp 用的模型档格式），附一个 HTTP server，可调的参数最多。**MLX** 是 Apple 为 Apple Silicon 做的框架，`mlx-lm` 可以在 Mac 上执行与微调模型。

什么时候用：数据不能离开机器、要离线运作、开发与测试时不想每次付费、量大到 API 费用超过硬件成本。代价是质量通常较差、可用的上下文窗口较短、工具调用较不稳定，而且硬件与维运都是你的事。笔记助理开发时可以先接 Ollama 的小模型（例如 `qwen3:0.6b`）先确认整条流程能动，再切回云端模型比质量。选模型的顺序也一样：先用最强的模型确认任务做得到，再用 eval 决定能不能换成更小、更便宜或本地的模型（→ S8 Evals 方法论、S18 部署与架构）。

**量化**（quantization）是把每个参数用更少的比特存，例如从 16 比特降到 4 比特：省下大量内存，质量略降。本地模型几乎都跑量化版。

**粗估内存**：参数量 × 每个参数的字节数。8B（80 亿参数）模型量化到 4-bit，每个参数 0.5 byte，权重约 4 GB，加上执行时的额外开销约需 4–5 GB；再加上 KV cache，它随 context 长度增加（见[模型速成〈KV cache〉](/zh-cn/guide/app-first/#kv-cache以及为什么输出-token-比较贵)；量化的细节见深入：[S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)、[S5 推论与 serving](/zh-cn/stages/s05-inference/)）。

<details class="deep">
<summary>深入一点：模型从哪里取得、怎么挑</summary>

- **闭源与开放权重**：闭源模型（例如 Claude、OpenAI 的 GPT 主力模型、Gemini）拿不到权重，只能通过 API 使用（供应商自家、云端平台或聚合服务转接）；开放权重模型（例如 Llama、Qwen、Gemma、DeepSeek、Mistral 的开放权重系列、OpenAI 的 gpt-oss）可以下载到自己的机器或服务器上执行，也能微调。前者通常质量最好、维运最少；后者数据不离开、可控性高，但硬件与维运都要自己负责。
- **取得管道**：供应商 API 直接调用；聚合服务（例如 OpenRouter）用一组 OpenAI 兼容 API 接很多家模型，方便比较，但多了一层转手；Hugging Face Hub 是开放权重模型的集散地，可以下载模型或用它的推论服务；本地执行则用 Ollama、llama.cpp，或有图形界面的 LM Studio。
- **怎么挑**：先列出任务的硬条件（数据能不能出去、context 长度、要不要工具调用与结构化输出、延迟与预算），删掉不符合的，再用你自己的 eval 比剩下的几个。公开排行榜只能当初筛，见 S8 Evals 方法论的 benchmark 一节。

</details>

#### Ollama 的 context 长度

Ollama 超过默认 context 时可能默默截掉较早的内容而不报错：用 Ollama 跑长 prompt 前，先设置 `num_ctx` 并用 `ollama ps` 确认。

<details class="deep">
<summary>深入一点：默认值与被截掉时的样子</summary>

Ollama 默认 context 依 VRAM（显示内存）而定（24 GiB 以下为 4K）；prompt 超过时，默认会丢掉较早的内容（只在服务器 log 留警告），API 不一定回错误。请设置 `num_ctx` 或 `OLLAMA_CONTEXT_LENGTH`，并用 `ollama ps` 确认。之后各章用 Ollama 跑长 prompt 的练习，都要先做这一步。

没有报错，也可能已经丢掉部分 prompt。沿用前面「20 篇笔记共约 3 万 token」的假设，这远超过 4K。若不调整，前面的系统提示词和大部分笔记可能被默默丢掉，模型只看到最后一小段，表面上只是回答质量差。

</details>

### ★ 推理模型要注意什么？

推理模型回答前会先产生一段思考，这段思考要付钱、占输出上限，也让第一个可见的字晚很多出现。

推理模型（reasoning model）是什么，见[模型速成〈训练阶段〉](/zh-cn/guide/app-first/#训练阶段pretrain--sft--偏好--rl--reasoning)（深入：[S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)）。从应用端看，要知道这几件事：

- **思考 token 以输出 token 计价**，而且算在输出上限内。
- **控制方式各家不同、而且一直在变**。查证时（2026-11）：OpenAI 用 `reasoning.effort`；Anthropic 的新模型改用 adaptive thinking 加 `effort`，旧的 `budget_tokens` 已弃用（deprecated），新模型会拒绝。写程序前一定要看当下的文档。
- **原始思考内容通常看不到**，只拿得到摘要或加密内容。多轮工具调用时，必须把上一轮的思考区块（或 reasoning item）**原封不动**传回去，否则会出错或质量下降。
- **Interleaved thinking**：模型在两次工具调用之间也会思考，对 agent（→ [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)）很重要。
- **UX**：界面要让用户知道「正在思考」，并允许取消。

假设笔记助理把输出上限设为 1,000 token，模型思考用了 900，就只剩 100 token 回答。答案可能在句子中间截断，停止原因是达到上限。用推理模型时，输出上限也要包含思考用量，并在 log 里记录停止原因。

### ★ 每次调用要记下什么？

每次调用都留下一笔结构化记录：用了哪个模型、多少 token、多少钱、多久、成功与否。从第一天就记，因为后面的错误分析与成本管控都要读这些数据。

最简单的做法是每次调用写一行 JSONL（每行一个 JSON 对象）。笔记助理那次调用的记录：

```json
{"ts":"2026-11-07T10:00:00Z","model":"…","input_tokens":2000,"output_tokens":300,"cost_usd":0.0105,"ttft_ms":800,"latency_ms":6000,"retries":0,"status":"ok"}
```

有了它，「这周总共花多少」「哪类问题特别慢」都只是一个查询。

系统变复杂之后（一个请求里有检索、多次 LLM 调用、工具执行），改用 **trace**：一次请求的完整记录，由多个 **span** 组成，每次 LLM 调用、每次工具执行各是一个 span，彼此有父子关系，看得出时间花在哪里。**OpenTelemetry** 是记录 trace 的开放标准，它的 GenAI semantic conventions 规定了 LLM 调用的字段名称，例如 `gen_ai.request.model`、`gen_ai.usage.input_tokens`。照标准命名，就能换不同的 trace 后端查看。

**反馈收集**的最小版本也从这里开始：每则回答旁放「赞 / 倒赞」，存下时连到那次回答的 trace ID。之后看到一个倒赞，就能直接打开当时的完整 prompt 与回应。

这些记录会用在 S8 Evals 方法论的错误分析。等系统稳定才补，就会少掉最早那批真实数据。Prompt 与回应全文也可能含个人数据，是否记录、保存多久，都要现在决定（→ [S16 安全与治理](/zh-cn/stages/s16-security/)）。

<details class="deep">
<summary>准备动手做：GenAI conventions 的常用字段与后端</summary>

- **常用字段**：`gen_ai.operation.name`、`gen_ai.provider.name`、`gen_ai.request.model`、`gen_ai.usage.input_tokens`、`gen_ai.usage.output_tokens`、`gen_ai.response.finish_reasons`。成本、TTFT、用户 ID 用自订属性。
- **两点要注意**：这份规范在查证时（2026-11）仍是 Development 状态，字段可能还会改；规范中没有标准的「成本」字段，成本要自己算、存成自订属性。
- **规范的位置**：已搬到独立的 repo（见延伸阅读），以那里的 client inference span 文档为准。
- **后端**：Jaeger、Langfuse、Phoenix 等都支持 OTLP，都能在本地用 Docker 跑。

</details>

### ★ 输出会变怎么测试？

模型的输出每次可能不同，所以测试不比对模型的原文，而是分层：自己的逻辑用假模型测，真实输出只检查性质。

即使 temperature 设 0，输出也不保证完全一样；而且部分 API 已经不让你设 temperature（见下方〈[Sampling 参数的限制](#sampling-参数的限制)〉）。笔记助理的测试分四层：

1. **Mock**：测自己的程序逻辑（重试、解析、错误处理）时，把模型换成假的，返回固定内容或固定错误。例如让假模型先回 429 再回正常内容，检查调用层只尝试 2 次。
2. **Record / replay**：第一次打真实 API，把 HTTP 交互存成文件（fixture），之后的测试都重播它，不连网、每次结果一样、不花钱。换 prompt 或换模型时重新录制，并查看差异。
3. **Snapshot**：对「你送出去的东西」做 snapshot，例如组好的系统提示词与工具定义。比起对模型输出做 snapshot，这稳定得多，也最能抓到不小心改坏 prompt 的情况。
4. **断言性质而非比对全文**：对真实输出只检查性质，例如 JSON 合法、引用的笔记标题确实存在、长度在范围内。完整的质量评估是 [S8 Evals 方法论](/zh-cn/stages/s08-evals/) 的事。

测试失败后一直重跑到通过，会让不稳定（flaky）的测试藏住真正的问题。确定性的 mock、replay 测试要放在 CI（持续集成）必过。打真实模型的测试则另外跑 N 次，以通过率阈值判断，例如 10 次至少过 9 次，并记录每次结果。

#### Sampling 参数的限制

在 Anthropic API 版本 `2026-10-21` 下（2026-11 查证），Claude 模型不接受 `temperature`（`top_p`、`top_k` 也一样，带了会回 400）；需要控制抽样的实验，请用本地模型或文档明确支持的 provider。

<details class="deep">
<summary>深入一点：API 版本、SDK 与其他 provider</summary>

查证时（2026-11），Anthropic API 版本 `2026-10-21` 下，Messages 请求只要带 `temperature`、`top_p` 或 `top_k`，任何 Claude 模型都会回 400。各语言 Anthropic SDK 的最新主版本都送这个 API 版本；较旧的主版本仍送 `2023-06-01`。不过 Claude 4.7 之后的模型在旧版 API 下也只接受默认值。OpenAI 的推理模型也限制这些参数。所以「把 temperature 设成 0 来降低杂讯」在这些模型上行不通：比较时用模型的默认抽样、每个条件多跑几次取平均。需要控制抽样的实验，请用本地模型（Ollama、llama.cpp），或文档明确写出支持这些参数的其他 provider / 模型，并在记录里写明。这类规则变动很快，动手前先查当下的文档。

</details>

<section class="deep-section">

### ○ 模型能在浏览器里跑吗？

模型直接在用户的浏览器里跑（WebGPU / WASM），没有服务器成本、数据不离开设备。限制是模型要先下载（通常数百 MB 起跳）、只能用小模型、设备支持度不一。适合分类、摘要、embedding 这类小任务。S17 产品与 AI UX 会再谈它在产品上的位置。

</section>

## 实践

理解路线（不写程序）：做完「先试一下」就可以跳到自我检查。

### 先试一下（约 10 分钟）

**1.** 下面五种情况，调用层该不该重试？(a) 429（请求太频繁），带 `retry-after: 5`；(b) 401（未通过身分验证）；(c) 503（服务暂时无法使用）；(d) 400（请求内容有误）；(e) 流式到一半网络断线。

<details class="hint">
<summary>对照答案</summary>

该重试：(a) 等 5 秒再试；(c) 指数退避加抖动；(e) 属于网络中断，可以重试，但调用之后若有副作用要靠 idempotency key 防重复。不该重试：(b) 密钥或权限问题、(d) 请求格式错，重试几次结果都一样。

</details>

**2.** 自己走一次笔记助理的账：系统提示词加笔记 3,000 token、每个问题 100 token、每个回答 400 token，用讲义的示意单价，算第 1 轮与第 5 轮各花多少钱。

<details class="hint">
<summary>对照答案</summary>

第 1 轮：输入 3,100 × 3 / 1,000,000 = 0.0093，输出 400 × 15 / 1,000,000 = 0.006，共 0.0153 美元。第 5 轮要带上前 4 轮的问答：输入 3,000 + 4 × 500 + 100 = 5,100 token，0.0153 + 0.006 = 0.0213 美元。输出不变，输入逐轮变多。

</details>

### 必做：可靠的 LLM 调用层

**目标**：写一个小模块，支持流式输出、能取消、会正确重试、会记录成本，并用离线测试证明它真的会。

**步骤**
1. 写一个 `callLLM` 函数：送一段 messages，返回文字与 usage。准备一份单价配置文件（输入 / 输出单价，抄自 provider 的 pricing 页并记下日期），用 usage 算出每次的成本。测试用的输入固定成 20 个短 prompt，例如「用一句话解释 HTTP 状态码 N 的意思」，N 依次取 200、201、204、301、302、304、400、401、403、404、409、413、418、422、429、500、502、503、504、529。
2. 加上流式：把 token 一边收一边印出来，并量 TTFT（送出到第一个文字 chunk）与总延迟。
3. 加上取消：给一个超时或按键触发的取消，确认连接真的被关闭。log 里记下取消的时间戳记与最后一个收到的 chunk 的时间戳记。
4. 写一个本地的 mock server，可以依设置返回：带 `retry-after: 2` 的 429（第一次回 429、第二次回正常回应）、连续的 500、400、流式到一半送出 error 事件、两个 chunk 之间停 10 秒。
5. 实践重试：只重试可重试的错误，指数退避加 jitter，遵守 `retry-after`，最多重试 3 次。先把 SDK 内置的重试关掉（例如 `maxRetries: 0`），否则你测到的是 SDK 的行为。
6. 每次调用写一行 JSONL log：时间、模型、输入 token 数、输出 token 数、成本、TTFT、总延迟、重试次数、最终状态。
7. 用 record / replay 录一次真实调用，写测试重播它。
8. 只改设置（环境变量或配置文件）把 `callLLM` 切到本地模型（例如 Ollama 的 OpenAI 兼容 API 加 `qwen3:0.6b`），跑其中 5 个 prompt。

**验收**
- 对真实模型调用 20 次，log 里 20 笔都有上面 9 个字段；任选 3 笔，手算成本和 log 完全一致。
- 对 mock server：429 那次在第 2 次尝试成功，两次尝试间隔 ≥ 2 秒；连续 500 时总共尝试 4 次（1 次 + 重试 3 次）后才报错；400 只尝试 1 次。
- 闲置 10 秒的流式会被你的 chunk 间超时中断，log 记为超时而非成功。
- 取消后 500 ms 内不再印出新的 chunk：log 里「最后一个 chunk 的时间戳记 − 取消时间戳记」≤ 500 ms（可以是负数），而且连接已关闭。
- 拔掉网络，整个测试套件连续跑 10 次都通过。
- 切到本地模型的 5 笔 log 一样有 9 个字段（成本记为 0），程序除了设置之外没有改动。

**提示**
- TypeScript：官方 SDK（`@anthropic-ai/sdk` 或 `openai`），或直接用 `fetch` + `ReadableStream`；`AbortController` 处理取消；mock server 用 `node:http` 或 [MSW](https://mswjs.io/)；测试用 Vitest。
- Python：官方 SDK 或 [httpx](https://github.com/encode/httpx) + `asyncio`；mock 用 [respx](https://github.com/lundberg/respx)，record / replay 用 [pytest-recording](https://github.com/kiwicom/pytest-recording)（基于 VCR.py）；mock server 用 FastAPI 或标准函数库的 `http.server`。
- 成本：20 次小调用通常不到 1 美元。不想付费就全程用 Ollama，429 / 500 都由 mock server 模拟。
- 时间不够的话，先完成 429 / 500 / 400 三种 mock 与对应验收，流式中途错误与 chunk 间超时之后再补。
- 卡住时：
  - 重读：[出错时该不该重试？](#-出错时该不该重试)（公式在展开区块）、[streaming](#-怎么让回答边产生边显示)、[测试](#-输出会变怎么测试)
  - 延伸：Anthropic〈Errors〉页的 HTTP errors 段、AWS 那篇的「Jitter」段

:::note[实测（2026-12-09）]
**环境**：Apple M1 Max、64 GB 内存，Ollama 0.40.21 跑 `qwen3:0.6b`（关闭思考），全程本地，成本 0。由 Claude Code 依本题规格写程序并执行。

**做了什么**：步骤 1–7。步骤 1 的「真实模型」就是这个本地模型，所以没有单价配置文件，也没有付费 API 的成本与延迟数字；步骤 8「切到本地模型」也就没有另外做。

**结果**：20 次调用的 log 都有 9 个字段。第 1 次要先加载模型，TTFT 885 ms；之后 19 次的 TTFT 中位数 21 ms、总延迟中位数 198 ms（同样不计第 1 次，另外重跑 3 次的中位数是 12–22 ms 与 170–175 ms）。只连本地 mock server 的测试（429、连续 500、400、流式中途出错、chunk 间停 10 秒、取消、重播录下的调用）连续跑 10 次都通过；取消时，log 里最后一个 chunk 都比取消早 62–99 ms。没有实际拔网络测试。

**对照讲义**：[什么时候用本地模型？](#-什么时候用本地模型)提到本地模型质量通常较差，建议先用 `qwen3:0.6b` 确认整条流程能动，再切回云端模型比质量。这次正是如此：速度没问题，质量不行。prompt 用繁体中文，20 个回答却都夹杂简体字（共跑 4 次，每次都是 20 / 20）。第一次跑的 20 个解释里至少 5 个是错的，例如把 304 说成找不到资源、把 504 说成请求方法不对；重跑时 413、418 也每次都答错。

**讲义没提到的：输出要跟用户的语言一致**：在 system prompt 要求「一律使用繁体中文（台湾用语）」之后，跑 4 次仍有 15–17 / 20 个回答带着简体字，只是大多只剩开头的「状态」两个字（48 笔里有 38 笔），提示词挡不住。最后在调用层加一个输出语言设置，流式时用 OpenCC 逐字把每个 chunk 转成繁体；转换后再用同一套字表检查，4 次都没有剩下简体字，这只证明转换每次都有执行。逐字转换有两个限制：它只换字形，「服务器」「用户」这类大陆用语不会变成台湾用语「伺服器」「使用者」，要转用语得等整段文字收齐再转；它也会改到本来就是繁体的字，例如台湾法规写的「雇主」会被改成「僱主」。字形对了，答错的还是错，所以讲义建议的做法仍然成立：小模型拿来测调用层，回答质量要换更强的模型再比。
:::

<section class="deep-section">

### 进阶：系统项目 A6：开始你的系统

这是系统项目的第一步（各步代号见[代号说明](/zh-cn/guide/how-to-use/#代号怎么读)）：你要选定一个主题，之后的 13 章（S7–S19）都在同一个系统上加能力。

**选主题**：好主题要有**自己的文档**（不是网络上随手可得的）、有一些**能做事的动作**（创建、修改、寄送）、可以有 **2–3 位用户**，而且**你自己会真的用**。这样后面的 RAG、工具、安全、多用户部署都练得到。四个示例主题见[系统项目〈选一个主题〉](/zh-cn/projects/system-thread/#选一个主题)；不确定就选笔记助理。

**目标**：做出一个能流式聊天、每次调用都有 trace 与成本、能收集反馈、能切换云端与本地模型的最小系统。

**步骤**
1. 做一个最小的聊天界面：输入框、流式显示、停止按钮。网页、Gradio、Chainlit、Streamlit 或 CLI 都可以（做法见提示），流式、停止与反馈的验收标准都一样；完整的前端在 S17 产品与 AI UX。
2. 用必做题的调用层（或同等功能的 SDK 设置）接上模型。
3. **Naive 版 context**：把你的文档全文（或前 N 个 token）直接塞进系统提示词。这是故意的简化，S9 检索与 RAG 会换成检索、S11 Context engineering 会做预算管理；现在先让系统能用，并在 trace 里看到它花了多少 token。
4. 用配置文件或环境变量切换云端模型与本地模型（Ollama 或 llama.cpp），程序其他部分不用改。
5. 每次 LLM 调用产生一个 OpenTelemetry span，用 `gen_ai.*` 字段记录模型、provider、token 数，另外加上成本、TTFT、总延迟；送到一个可在本地查看的后端。每则助理消息都存下它的 trace ID。
6. 在每则回答旁放「赞 / 倒赞」按钮和选填的文字反馈（CLI 版可以用 `/good`、`/bad 原因` 这类指令），存下来并连到同一个 trace ID。
7. 每个请求带一个用户 ID：先用配置文件或 request header 切换即可，不必做登录（正式的身分验证在 A18 多用户部署）。用户 ID 写进每个 trace 与每笔反馈；之后 A9 附引用的 RAG、A13 分层记忆的隔离测试都用它。
8. 自己开始用它，在进入 S8 Evals 方法论前累积至少 30 段真实对话。

**验收**
- 最近 50 次 LLM 调用，100% 都有 trace，而且每个 trace 都有模型、provider、输入 / 输出 token 数、成本、TTFT、总延迟。
- 对 mock 的 429、连续 500、400，系统的重试行为符合必做题的三条数字标准。
- 只改设置就能切到本地模型；同一组 5 个问题在云端和本地各跑一次，两边的 trace 都看得到，并各记录平均延迟与总成本。
- 任选 5 个反馈，都能从反馈找到对应的 trace。
- 用两个不同的用户 ID 各送 3 个请求，6 个 trace 都带着正确的用户 ID。
- 按停止后 1 秒内不再出现新文字，trace 标记为「已取消」。
- 进入 S8 Evals 方法论前，累积 ≥ 30 段真实对话。

以笔记助理为例：把最近 20 篇笔记全文塞进系统提示词，问「我上个月对 X 项目的结论是什么」；在 trace 记录实际输入 token 数，作为 S9 检索与 RAG 要降下来的基准。讲义假设的 3 万 token 不是实测目标。

**提示**
- TypeScript：Vercel AI SDK 的 `streamText` + `useChat` 可以很快做出界面；它的 telemetry 设置可接 OpenTelemetry（参数名称随版本改过，以 Telemetry 页为准）；本地模型可通过 OpenAI 兼容 provider 或 [Ollama community provider](https://ai-sdk.dev/providers/community-providers/ollama)。
- Python：FastAPI + SSE 做后端；LiteLLM 统一云端与本地调用；[OpenLLMetry](https://github.com/traceloop/openllmetry) 或自己用 OpenTelemetry SDK 建 span。
- 不写前端的话，界面可以全部用 Python 做（时间和网页版差不多，甚至更少）：
  - [Gradio](https://www.gradio.app/docs/gradio/chatinterface) 的 `gr.ChatInterface`：回应函数写成 generator、逐段 yield 就是流式；流式时会出现停止键（`stop_btn`，默认打开）；赞 / 倒赞默认不显示（`flagging_mode` 默认是 `"never"`），设 `flagging_mode="manual"` 才会出现（`flagging_options` 的默认值 Like / Dislike 会显示成赞 / 倒赞，存成 CSV）；要把反馈连到 trace ID，改用 `gr.Chatbot` 挂 `.like()` 事件自己存。
  - [Chainlit](https://docs.chainlit.io/)：用 `msg.stream_token()` 流式；任务执行中界面有停止键，按下会取消任务并调用 `@cl.on_stop`；内置的赞 / 倒赞与文字反馈要先打开 data persistence，或自己做两个按钮。
  - [Streamlit](https://docs.streamlit.io/develop/api-reference/write-magic/st.write_stream)：`st.write_stream` 流式、[`st.feedback`](https://docs.streamlit.io/develop/api-reference/widgets/st.feedback) 做赞 / 倒赞；停止会中断整次脚本执行，比较难确认模型连接有没有关，要特别用 log 验证。
  - CLI：Ctrl-C 当停止键（拦下 `KeyboardInterrupt` 或取消 asyncio task，再关闭流式连接）；反馈用指令输入。
  - 不管哪一种，停止都要真的取消后端的模型流式，而不只是画面不再更新：用 log 的取消时间戳记与最后一个 chunk 的时间戳记确认。
- Trace 后端：[Jaeger](https://www.jaegertracing.io/)（纯 tracing）、[Langfuse](https://github.com/langfuse/langfuse) 或 [Phoenix](https://github.com/arize-ai/phoenix)（有 LLM 专用接口），都能在本地用 Docker 跑。
- 成本：用便宜的模型自己日常使用，一周通常在数美元以内；全程用本地模型则免费，只是质量较差。
- 本地模型：用 Ollama 时先调大 context（见上方〈[Ollama 的 context 长度](#ollama-的-context-长度)〉）。步骤 3 的 naive context 可能有数万 token，要设得比它大，或先只塞部分文档。
- 卡住时：
  - 重读：[tracing](#-每次调用要记下什么)、[SDK 差异](#-怎么换-provider-不重写)
  - 延伸：OpenTelemetry GenAI conventions 的 client inference span 文档、AI SDK 的 Chatbot 页

</section>

## 自我检查

1. 为什么多轮对话的成本会随轮数累加？有哪两种方法可以降低它？（其中一种在 S11 Context engineering。）

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：本章的无状态调用方式要自行带上所需历史；若保留完整历史，成本会逐轮增加。降低方法是让不变的开头命中 prompt caching，以及截断或摘要旧对话。**常见错法**：以为模型记得上一轮。**回读**：[一次 API 调用长什么样？](#-一次-api-调用长什么样)

   </details>

2. 流式的 HTTP 状态码是 200，为什么你的程序还是要处理错误？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：状态码在流式一开始就送出了，之后的错误会以 `error` 事件出现在流式中间。**常见错法**：以为 200 就代表整段回答成功。**回读**：[怎么让回答边产生边显示？](#-怎么让回答边产生边显示)

   </details>

3. 一个调用之后要寄出 email，网络在收到回应前断线了。直接重试会有什么问题？要怎么设计才安全？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：email 可能已经寄出，重试会寄第二封；为动作产生 idempotency key，执行前查是否做过，做过就返回上次的结果。**常见错法**：以为重试最多只是多付一次钱。**回读**：[出错时该不该重试？](#-出错时该不该重试)

   </details>

4. 「OpenAI 兼容 API」可以让你换 provider 时完全不改程序吗？举两个可能不同的地方。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：不能保证；例如停止原因的名称、usage 字段名称、系统提示词与工具调用的格式、某些参数是否支持。**常见错法**：把「兼容」当成完全相同。**回读**：[怎么换 provider 不重写？](#-怎么换-provider-不重写)

   </details>

5. 情境题：你的团队想把所有 LLM 测试都设成 temperature 0，然后比对完整输出字符串。你会怎么回应？（提示：temperature 0 不保证输出相同，而且有些模型根本不接受这个参数。）请提出替代的测试分层。（理解路线：说出「不比对原文、只检查性质」的理由即可）

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：分层要包含 mock、record / replay、对送出内容做 snapshot、对真实输出只断言性质，再加上 flaky 政策（通过率阈值）。**常见错法**：只说「多跑几次」而没有分层。**回读**：[输出会变怎么测试？](#-输出会变怎么测试)、[Sampling 参数的限制](#sampling-参数的限制)

   </details>

6. 笔记助理接上 Ollama 后，回答好像完全没看到前面的笔记，API 也没有报错。最可能的原因是什么？要设置什么、用什么指令确认？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：prompt 超过 Ollama 的默认 context，较早的内容被默默丢掉；设置 `num_ctx`，用 `ollama ps` 确认。**常见错法**：以为没报错就代表整段 prompt 都送进去了。**回读**：[Ollama 的 context 长度](#ollama-的-context-长度)

   </details>

<section class="deep-section">

## 延伸阅读

讲义已经涵盖这一章需要的内容。下面的数据适合想查原始规格、看更多细节或换成别的语言与框架的人，都不是必读。

### 官方文档

- Anthropic API 文档三页：[Messages](https://platform.claude.com/docs/en/api/messages)、[Streaming messages](https://platform.claude.com/docs/en/build-with-claude/streaming)、[Errors](https://platform.claude.com/docs/en/api/errors) — 完整的请求字段、所有 SSE 事件类型、每个错误码的说明。用 OpenAI 的话，读对应的 [Streaming API responses](https://developers.openai.com/api/docs/guides/streaming-responses) 与 [Error codes](https://developers.openai.com/api/docs/guides/error-codes)。
- Anthropic [Thinking](https://platform.claude.com/docs/en/build-with-claude/thinking) 与 OpenAI [Reasoning models](https://developers.openai.com/api/docs/guides/reasoning) — 推理模型的参数、计价、多轮时怎么传回思考内容。变动很快，以当下版本为准。
- Anthropic [Batch processing](https://platform.claude.com/docs/en/build-with-claude/batch-processing)、[Rate limits](https://platform.claude.com/docs/en/api/rate-limits)、[Pricing](https://platform.claude.com/docs/en/about-claude/pricing) — 实际的批量流程、各层级的限制与当下单价（必做题的单价配置文件从这里抄）。
- [Ollama: OpenAI compatibility](https://docs.ollama.com/api/openai-compatibility)、[llama.cpp server](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md)、[mlx-lm](https://github.com/ml-explore/mlx-lm) — 本地模型三种跑法的安装与参数。
- [MDN: Using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) — SSE 格式本身的规则。

### SDK 与框架

- [Vercel AI SDK 文档](https://ai-sdk.dev/docs/introduction) — Introduction、Generating Text、[Chatbot](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot)；TypeScript 做 A6 流式聊天与 trace 的界面最快的路。
- [AI SDK: Telemetry](https://ai-sdk.dev/docs/ai-sdk-core/telemetry) 与 [Testing](https://ai-sdk.dev/docs/ai-sdk-core/testing) — 在 AI SDK 里接 OpenTelemetry、用 mock 模型写测试。
- [AI SDK: Stream Protocols](https://ai-sdk.dev/docs/ai-sdk-ui/stream-protocol) — 后端怎么把文字、工具调用、自订数据一起流式输出给前端；S17 产品与 AI UX 做完整界面时会用到。
- [LiteLLM 文档](https://docs.litellm.ai/docs/)的 Getting Started 与 [Fallbacks](https://docs.litellm.ai/docs/proxy/reliability) — Python 的统一调用接口；也可以当 gateway，集中管理密钥、预算与 fallback（→ S18 部署与架构）。

### 可靠性与可观测性

- [AWS: Timeouts, retries, and backoff with jitter](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter) — 重试与 jitter 的经典说明，不限 LLM；涵盖 timeout 怎么设、重试为什么要有上限并集中在一层，以及加 jitter 的理由。
- [Stripe: Designing robust and predictable APIs with idempotency](https://stripe.com/blog/idempotency) — idempotency key 在真实支付系统里的设计。
- [IETF draft: The Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/) — idempotency key 标准化的进度。
- [OpenTelemetry GenAI semantic conventions](https://github.com/open-telemetry/semantic-conventions-genai) — 读 `docs/gen-ai/` 下的 client inference span 与 metrics，有完整的字段清单。仍在 Development 状态。
- [applied-llms.org: What We've Learned From A Year of Building with LLMs](https://applied-llms.org/)（2024-06）— 读 Operational 部分，实际团队的经验谈。

### 浏览器内模型

- [transformers.js](https://github.com/huggingface/transformers.js)、[WebLLM](https://github.com/mlc-ai/web-llm)、[Chrome built-in AI](https://developer.chrome.com/docs/ai/built-in) — ○ 浏览器内模型的三种做法。

### 中文资源

- [iThome 2025〈前端工程师的AI应用开发实战：30天从Prompt到Production〉](https://ithelp.ithome.com.tw/users/20129072/ironman/8834) — 繁中；前端视角的 AI 应用。内容未逐篇核对，当辅助读物。
- [datawhalechina/llm-cookbook](https://github.com/datawhalechina/llm-cookbook) — 简中；吴恩达系列短课的中文版，〈Building Systems with the ChatGPT API〉可当 API 入门暖身。示例偏旧、以 OpenAI 为主。
- [datawhalechina/base-llm](https://github.com/datawhalechina/base-llm) — 简中；附录（Extra-chapter）有一篇以 MiniMax API 为例的 API 调用入门（基本对话、流式、多轮、OpenAI 兼容）。

</section>
