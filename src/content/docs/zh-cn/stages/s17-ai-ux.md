---
# Generated from src/content/docs/stages/s17-ai-ux.md by scripts/zh-cn.mjs. Do not edit.
title: S17 产品与 AI UX
head:
  - tag: title
    content: AI UX 设计：让人敢用的 AI 界面（S17）｜Token2Agent
description: AI 产品与 UX 设计：判断需求该不该用 AI，设计流式、工具状态、停止、确认与引用的界面，让用户愿意信任、也能纠正 AI，并把反馈接回 evals。
sidebar:
  order: 17
  label: S17 产品与 AI UX
---

:::note[这一章]
**前置**：[S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)。学完 S6 就可以提早做本章必做题，但要先读本章的工具状态、核准与取消机制；必做题另需基本后端与测试能力，选网页版本时还需要前端基础。进阶题会用到 [S8 Evals 方法论](/zh-cn/stages/s08-evals/)、[S13 Memory 与个性化](/zh-cn/stages/s13-memory/)、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)、[S16 安全与治理](/zh-cn/stages/s16-security/)的成果。讲义会引用 S14 与 S16 的几个例子，未读可略过

**衔接**：→ [S18 部署与架构](/zh-cn/stages/s18-deployment/)、[S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/)
:::

:::tip[理解路线重点]
- 好的 AI 界面让人随时看到它在做什么，也能随时按停止拦下它。
- 笔记助理寄信寄到一半被停止时，要先查证寄了没，才告诉用户结果。
- 确认只留给寄信这类收不回的动作；问太多，用户就会不看直接按。
:::

## 在做什么

S6 LLM API 与应用基本功介绍过流式与取消，这一章接着做出用户能理解、拦下并纠正的聊天界面。S16 安全与治理引用了 Anthropic 说明 Claude Code auto mode 的文章：Claude Code 用户会核准 93% 的手动权限提示（approval fatigue）。因此也要检查确认画面是否真的有用。界面会影响能收集哪些数据、上线后要监控什么，所以排在 S18 部署与架构之前。

## 学完能

- 用几个具体问题判断一个需求该不该用 AI，并提出从最小范围开始的上线方案。（讲义与自我检查）
- 画出一次 agent 执行的画面流程（流式、工具状态、停止、确认、引用），并说明按下停止时，执行中的工具为什么先标「取消中」。（讲义与自我检查）
- 为 agent 做一套 UI 状态机，任何时候按停止都不留下不一致的状态。（必做）
- 把工具调用呈现成合适的组件。（必做：工具卡片；进阶：generative UI）
- 设计能连回 trace、能流入 eval 数据集的反馈。（必做：explicit；进阶：implicit 与流入 evals）
- 主持一次小型易用性测试，并根据结果修正界面。（进阶）

## 讲义

用户需要从 agent 界面知道它正在做什么、有多少把握、怎么拦下，以及怎么回报错误。下面依操作流程说明流式、工具状态、停止、确认与引用，再看反馈、主动通知和易用性测试。

### ★ 一个例子走完全程

用户在笔记助理输入「把这周的会议笔记整理成摘要，寄给团队」。下表是一次顺利的执行，每一列是画面的一个状态（秒数是示意）：

| 时间 | 状态 | 用户看到的 | 用户能做的 |
|---|---|---|---|
| 0 s | `idle` → 送出 | 消息出现在对话中，送出钮变成停止钮 | 停止 |
| 0.3 s | 等待第一个事件 | 助理的位置出现 `正在思考…` 与跳动的三个点 | 停止 |
| 1.0 s | `running_tool` | 工具卡片「正在搜索笔记：会议，本周」，旁边有转圈图标 | 停止、点开卡片看参数 |
| 2.5 s | `running_tool` | 卡片变成「找到 5 则笔记」并列出标题，下方接着显示「整理 5 则笔记」 | 停止、点标题打开原笔记 |
| 5.3 s | `streaming` | 摘要一句句出现，句尾有引用标号 [1]、[2] | 停止、点引用 |
| 17.3 s | `awaiting_approval` | 寄信确认卡（agent 只用 `email_draft` 建草稿）：4 位收件人、主旨、完整内文，按钮「寄出」「修改」「取消」 | 核准、修改、拒绝 |
| 按下寄出后 | `done` | 确认卡变成「已寄出给 4 人，10:42」；消息下方出现赞 / 倒赞 | 给反馈、复制、重新生成 |

寄给别人采用 [S16 安全与治理](/zh-cn/stages/s16-security/) 的「草稿 → 用户按寄出」，agent 不直接调用 `email_send`。

同一个请求也可能走到四条分支：

- **空结果**：搜索找到 0 则。卡片写「本周没有会议笔记」，助理不硬写摘要，而是问「要改查最近 14 天吗？」
- **错误**：搜索工具超时。卡片标「失败」并写原因，助理换方法或请用户重试；已显示的内容不消失。
- **中断**：用户在摘要写到一半时按停止。文字停在原处并标上「已中断」，没有卡片停在「执行中」。
- **拒绝**：用户在确认卡按「取消」。agent 收到「用户拒绝寄出」这个工具结果，回复「已取消寄信，摘要保留在上面」，执行不算失败。

顺利路径一两天就做得出来；最花时间、最常出 bug 的是这四条分支。

### ★ 这件事该交给 AI 吗？

设计界面之前先问：多常发生？出错代价多大？用户能否快速检查？有没有不用 AI 的简单解法？

| 问题 | 「帮我找笔记」 | 「每周五自动把会议摘要寄给团队」 |
|---|---|---|
| 频率 | 每天好几次 | 每周一次 |
| 出错代价 | 低，再找一次就好 | 高，信寄出去收不回来 |
| 能否快速检查 | 能，标题一眼看完 | 难，要逐句对照原笔记 |
| 结论 | 直接做 | 先做「草稿 → 用户按寄出」 |

第二个功能适合 **start small**：先做「建议 → 用户确认」，累积记录（例如 20 周里几乎不改草稿）再放宽自主程度。

用户说不好用时，先检查界面是否让他看得懂、能拦下或修正 AI。[applied-llms.org](https://applied-llms.org/) 强调，产品包含模型周围的整个系统，问题未必需要靠换更强的模型解决。

### ★ 怎么让等待不难熬？

体感等待取决于多快看到有意义的变化。流式让文字边产生边出现，体感延迟取决于第一个 token 的时间（TTFT，← [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)）。人机交互研究常引用 [Nielsen（1993，整理自 Miller 1968 与 Card et al. 1991）的三个阈值](https://www.nngroup.com/articles/response-times-3-important-limits/)：0.1 秒内感觉实时；1 秒内思路不会被打断，但会察觉延迟；超过 10 秒，注意力就会离开，需要看到进度。

用上面的例子算：摘要约 600 个 token，每秒产生 50 个，光写摘要就 12 秒，加上搜索与整理共 17.3 秒。不流式也不显示进度，用户要盯着空白画面 17 秒；照上表，画面没有任何一段超过 3 秒没变化。这就是**加载状态**（loading state）的原则：第一个 token 前先给占位提示，工具步骤本身就是最好的进度消息；跑好几分钟的任务改成步骤清单，完成时再通知。

流式能让用户看见生成过程，无法缩短完成时间。若内容要先经过输出 guardrail（← [S16 安全与治理](/zh-cn/stages/s16-security/)），或使用 structured output，可以先显示进度，完成后一次呈现。

<details class="deep">
<summary>准备动手做：流式显示的细节</summary>

- **不完整的 Markdown**：流式到一半的代码区块或表格还没收尾，直接渲染会闪烁或排版错乱。可以每次都渲染「目前全文」，并暂时补上未闭合的标记。
- **渲染频率**：每个 chunk 都重新渲染会拖慢页面，可以每个 animation frame 最多更新一次。
- **自动卷动**：用户往上卷阅读时，停止自动卷到底部，并显示「跳到最新」按钮。
- **边流式边检查**：需要输出检查时，可以缓冲到一个完整句子再检查、再显示，延迟增加一句的时间，但不必等整段。
- **工具参数**：工具调用的参数流式时是不完整的 JSON（← S6 LLM API 与应用基本功的 partial JSON），卡片上可以先显示工具名称，参数完整后再显示内容。

</details>

### ★ 工具结果怎么显示？

**Generative UI** 指模型的输出不只是文字，而是决定显示哪个 UI 组件、填入什么数据。最常见的是工具调用呈现：每个工具有对应的组件，依工具状态显示加载、结果或错误。组件的输入在 React 里叫 **props**，就像函数的参数。例如 `notes_search` 返回 5 则笔记，前端对每一则渲染一张 `NoteCard`，props 是 `{ title: "周一产品会议", date: "2026-11-02", snippet: "决定把上线日延到…", noteId: "n_381" }`，用户看到的是可点开的卡片，而不是一段 JSON。

卡片也是**透明度**的来源，要分层：默认只显示一行「正在搜索笔记：报税」，点开才看到完整输入与输出。12 个工具调用全展开等于没有信息。

Generative UI 通常让模型从现成组件中选择，再填入 props。这些 props 要视为不可信数据，渲染前先验证格式。Markdown 也要先 sanitize，清除可执行内容与自动加载的链接。不可信的图片或链接不能自动加载，EchoLeak 就是利用自动加载的 URL 送出数据（← S16 安全与治理）。

<details class="deep">
<summary>深入一点：AG-UI、MCP Apps 与现成框架</summary>

组件之外，有两个协定解决不同两方之间的问题：

- **AG-UI** 解决「agent 后端 ↔ 你的前端」：一套事件协定，定义文字流式、工具调用、状态快照与差异、执行生命周期等事件。不同的 agent 框架只要都送 AG-UI 事件，就能接上同一个前端。分类是：文字消息的开始 / 内容 / 结束、工具调用的开始 / 参数 / 结束、状态快照与差异、一次执行的开始 / 结束 / 错误；CopilotKit 是它的第一方 client。必做题的假后端可以照它定事件。
- **MCP Apps** 解决「MCP server ↔ 第三方 host」：MCP 的官方扩充（稳定版 spec 为 2026-01-26），让 MCP server 提供自己的交互 UI，在 AI 助理这类 host 里显示（MCP ← [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/)）。运作方式是工具链接一个 `ui://` 资源，host 把它放进 sandbox 的 iframe 渲染，两边用 JSON-RPC 沟通。MCP-UI 是它的前身社区项目，现在已并入这个标准，并提供 SDK。

只做自己的 web app、不打算被别人的 host 嵌入时，用不到 MCP Apps；AG-UI 也是选用的，自己定事件格式一样可以。

**Vercel AI SDK** 把每个工具调用表示成一个带 `state` 的 message part，例如 `input-available`（参数已完整、正在执行）、`output-available`（有结果）、`output-error`（失败）。前端依 state 切换卡片外观。它没有「取消中」或「已取消」状态，要自己从 abort 与后端查到的结果推出。

</details>

### ★ 停止、错误、空结果怎么处理？

把一次执行当成明确的状态机，前面的表格就是它的规格。执行的状态是 `idle → streaming → running_tool → awaiting_approval → done`，另外还有 `interrupted` 与 `error`。每个工具调用也有自己的状态：

| 工具状态 | 什么时候进入 | 卡片显示 |
|---|---|---|
| `awaiting_approval` | 要求核准，工具尚未执行 | 确认卡 |
| `running` | 工具开始执行 | 执行中 |
| `cancelling` | 执行中被要求取消或断线，结果未知 | 「已要求取消，正在确认…」 |
| `completed` | 收到结果，或查证确认已完成 | 完成 |
| `cancelled` | 查证确认没有执行，或停止时还在等核准 | 已取消 |
| `failed` | 执行失败，或查证确认失败 | 失败与原因 |

**停止**要一路传到后端（取消模型流式、要求中止工具）；部分完成的消息标成「已中断」，下一轮 context 也要知道。难的是已发出的副作用：用户按下「寄出」后、寄信还在执行时按停止，信可能已经寄出。所以卡片不能直接标「已取消」，要先进 `cancelling`，画面写「已要求取消，正在确认信件是否已寄出」。后端要先确认工具已停止（中止成功或已执行完），再用 S12 Agent loop 与 harness 的 operation ID（当成 idempotency key；还没读 S12 的话，就是 S6 LLM API 与应用基本功学过的 idempotency key）查实际结果，这时查到的才算数；工具还在跑时查不到 key，不代表没寄出，要继续留在 `cancelling`。查到后才标成 `completed`（「已寄出给 4 人」）、`cancelled`（「未寄出」）或 `failed`，并写进下一轮的 context。停止时还在等核准的工具从未执行，直接标 `cancelled`，不必查证。

**错误**分两种：工具失败是正常事件，卡片标失败、结果回给 agent 换方法；连接中断要保留已收到的内容，显示「重试」。**空结果**不是错误：明确告诉 agent 和用户「没找到」并给下一步，否则模型容易凭空补内容。

用户自己的动作（例如删除一则记忆）可以**乐观更新**（optimistic update）：先改画面，失败再回滚。agent 的动作不行：画面先显示「已寄出」再改口，比慢一秒更伤信任。

停止操作要传到后端，不能只移除前端的转圈画面（← S6 LLM API 与应用基本功）。如果没确认实际结果就标示已取消，可能把一封已寄出的信显示成未寄出。

<details class="deep">
<summary>准备动手做：状态机与取消的实践要点</summary>

- **用事件驱动**：状态机只接收事件（文字片段、工具开始、工具结果、要求核准、结束、错误、用户取消），输出目前状态。UI 只读状态，不自己判断。这样不写前端也能用测试驱动它跑完所有剧本。
- **工具调用用 ID 索引**：每个工具调用存成 `{ id, name, args, status }`，事件依 ID 更新对应的那一笔。
- **终止不变量**：进入 `interrupted` 或 `error` 时，所有 `running` 的工具改成 `cancelling`；停止时尚未核准的工具直接标 `cancelled`（从未执行，不必查证）；`cancelling` 只有在查到实际结果后才转成 `completed`、`cancelled` 或 `failed`。查不到（例如后端也断线）就留在 `cancelling`，卡片改写「结果未知，请自行确认」，不要猜。测试断言两件事：终止后没有任何工具是 `running`；假后端回复查询后，没有任何工具停在 `cancelling`。
- **取消的路径**：前端 `AbortController.abort()` → 后端检测到 client 断线（或收到取消请求）→ 停止 generator、取消模型流式、要求中止工具 → 记 log（例如「cancelled at event N」，方便测量延迟）。假后端收到取消后停止送事件；工具的实际结果用另一个请求依工具调用 ID 或 S12 Agent loop 与 harness 的 operation ID（当成 idempotency key）查询；后端要先确认工具已停止，查到的结果才算数，工具还在跑时查不到 key 不代表没执行。Python 的流式框架要确认 client 断线时 generator 真的会停。
- **核准是一种工具结果**：拒绝时回给 agent 的是「用户拒绝」这个结果，执行继续，而不是抛出例外结束整个执行。

</details>

### ★ AI 出错时怎么好撤回？

**Defensive UX** 的前提是 AI 一定会出错，要让错误容易发现、容易丢掉。[Eugene Yan](https://eugeneyan.com/writing/llm-patterns/) 整理的原则：

- **期待管理**：先说清楚能做什么、不能做什么，例如「我不会未经你确认就寄信」。
- **Easy dismissal**：用最小成本拒绝建议，例如补全用浅色文字，继续打字就消失。
- **Attribution**：标出哪些是 AI 产生、根据哪些来源，例如「由助理创建」加来源链接。

拒绝要点三下、接受只要一下，会让用户倾向接受，即使有关闭按钮也不算容易拒绝。这种设计会把承担 AI 错误的责任推给用户。

### ★ 用户该信它几分？

让用户的信任和 AI 实际的可靠度相符，叫**信任校准**（trust calibration）：太高错误会流出去，太低用户每次重查。[S8 Evals 方法论](/zh-cn/stages/s08-evals/)学过 calibration 与 abstention，这里处理怎么呈现：

- 不显示看不懂的原始分数，用少数几个等级，例如「有来源佐证 / 部分佐证 / 找不到来源」。
- 对 RAG 回答，最有用的信号通常是**引用**（← [S9 检索与 RAG](/zh-cn/stages/s09-rag/)）：每句标出来源，点开跳到原笔记的对应段落。
- 选择不回答时说明原因并给下一步，例如「笔记里没提到报税截止日，要列出相关的 3 则吗？」

找不到来源的句子有三种呈现：用不同样式逐句标示（信息最完整）、直接删掉（最保守，但可能删掉正确的常识）、开头注明「部分内容没有出处」（最省版面，但不知道是哪一句）。出错代价高的领域适合逐句标示，让用户知道哪一句要自己查。

等级要先验证和正确率有关。例如 200 题 golden set 中，标「有来源佐证」的 150 题答对 141 题（94%），标「找不到来源」的 50 题答对 30 题（60%）；两组差不多的话，显示它只会误导。

显示「信心 92%」不一定能帮助用户判断。这个数字很难解读，模型自己报的信心也常常不准（← S8 Evals 方法论）。

<details class="deep">
<summary>深入一点：逐笔的不确定性信号从哪来</summary>

S8 Evals 方法论的 judge 是离线评估用的，线上每一笔回答需要自己的信号，而 Claude 的 API 不返回 logprobs。常见做法：

- **Self-consistency**：同一题多跑 2–3 次，比对答案是否一致；不一致就降级。成本是 2–3 倍的调用。
- **线上 judge**：每笔回答跑一次在 S8 Evals 方法论校准过的 judge，延迟与成本都会增加。
- **引用覆盖率**：有来源佐证的句子占多少比例（← S9 检索与 RAG 的 citation 指标），几乎不增加成本，最适合 RAG 类的回答。但有引用不代表引用真的支持那句话，要搭配 S9 检索与 RAG 的 citation precision 抽查。

选好信号后，在 golden set 上依等级分组，像上面 150 / 50 的例子一样计算正确率。确认等级越高、正确率也越高，才用来显示。进阶题 A17 完整前端（[代号说明](/zh-cn/guide/how-to-use/#代号怎么读)）的第 0 步会做这个检查。

</details>

### ★ 什么时候该问用户？

确认画面要少见，而且内容看得懂，用户才会认真判断。这也是 S16 安全与治理提到 approval fatigue 后，需要处理的界面问题。**人工介入**（human-in-the-loop，HITL）有三个原则：

1. **只对高风险动作确认**。依 [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) 的风险分级：唯读不问；可复原的不问、事后提供「复原」；不可复原或影响他人的才问（auto 模式的做法；ask 模式仍会问中风险，← [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)）。
2. **显示实际会发生什么**。完整的收件人与内文、文件的 diff（改了哪些行的对照），而不是只问「确定吗？」。
3. **拒绝要便宜**。「修改」与「取消」和「核准」一样显眼，拒绝后 agent 继续工作。

算一次：一次执行 12 个工具调用，8 个唯读、3 个可复原（创建或编辑笔记）、1 个寄信。每个都问是 12 次确认；照分级只剩 1 次，用户一看到就知道「这次要注意」。也可以让 S16 安全与治理的 action classifier 先判断哪些要问人。

确认多到让用户反射性按核准时，效果比少而精的确认更差，还多了「用户核准过」这个错误的安全感。

### ★ 怎么收集用户反馈？

反馈把每次使用变成改进系统的数据，前提是每一笔都能对回 trace。**Explicit 反馈**是用户主动给的（赞 / 倒赞、错误原因）：信号清楚，但数量少、偏向不满意的人。**Implicit 反馈**从行为推断（复制、编辑草稿、重新生成）：数量多，但需要解读。

例子：一周 1,000 则回答，只有 30 则被按赞或倒赞（3%），却有 240 则被复制、90 则被重新生成。一份 200 字的草稿被改掉 120 字，修改比例 60%，可以当成一笔「草稿质量差」的信号。

复制可能表示喜欢，也可能是要贴给同事抱怨。重新生成可能因为答错，也可能只是想看另一种写法。Implicit 信号要先抽一批 trace 对照，才能解读。

两种反馈都要带 trace ID。再给自己做一个 **reviewer UI**：看 trace、标通过 / 失败、一键加入 golden set；它是 [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) 那套 data flywheel 的入口。

<details class="deep">
<summary>准备动手做：反馈事件的格式</summary>

- **最少字段**：`trace_id`、`message_id`、`type`（例如 `thumb`、`copy`、`regenerate`、`edit`）、`value`（赞 / 倒赞、修改比例等）、可选的 `reason`、时间戳记。少了前两个，这笔反馈就接不回 trace。
- **ID 从后端来**：trace ID 与 message ID 由后端在流式开始时送给前端，前端不要自己产生，否则对不上后端的 trace。
- **修改比例**：可以用编辑距离除以原稿长度；只要同一套计算方式前后一致，就能比较改版前后的变化。
- **Reviewer UI 只给自己用**：列出有负面反馈的 trace、标失败类型、导出到 eval 数据集。Gradio 或 Streamlit 就够了。

</details>

### ★ 主动通知怎么不烦人？

**主动型 agent**（proactive agent）不等用户开口就发消息，重点是打扰的成本。做法：设通知预算（例如每天最多 3 则）、能合并就做成每日摘要、每则都能一键关闭同类通知，并追踪「通知后有没有采取行动」。点击率低时，先按通知类型与发送时间拆开，看哪一类没人点，再决定合并、改时间或停掉。S19 真实 agent 系统与毕业专题会实践主动型 agent。

**个性化界面**（← [S13 Memory 与个性化](/zh-cn/stages/s13-memory/)）要让用户看得到、能编辑 agent 记得什么（「因为你说过偏好条列式摘要」）。

看不见的个性化容易让人觉得被监视；看得见又能修正的，才会累积信任。

### ★ 怎么知道界面好不好用？

**易用性测试**看真实用户操作界面，量的是行为，不是意见。找几位没参与开发的人做具体任务，边做边说出想法（think-aloud）；你只观察，不提示。每个任务记：完成与否、花多久、卡在哪里；修正最严重的问题后重测。

假设的例子（示意，不是实际测试结果）：任务「把上周的报税笔记整理后寄给会计师」。第二位用户没完成：确认卡要往下卷才看得到，他以为助理当掉了。把确认卡固定在输入框上方后重测，1.5 分钟完成。

直接问「你觉得好用吗？」容易得到客套话。2 位用户足以找出最严重的问题，但要比较改版前后的成功率，还需要更多人（← S8 Evals 方法论）。

<section class="deep-section">

### ○ 语音界面有什么不同？

语音界面的延迟要求更严格（说完到开始回应通常要在一秒内），还要处理插话（barge-in）与轮流说话。架构上可以用语音到语音的 realtime 模型，或接入语音识别、LLM、语音合成三段。

</section>

<section class="deep-section">

### ○ 浏览器端模型的产品取舍？

S6 LLM API 与应用基本功的选修介绍过在浏览器里跑模型（transformers.js、WebLLM、Chrome built-in AI）。产品上的取舍是：数据不离开设备、可以离线，换来第一次要下载模型的等待，以及只能用小模型。适合隐私敏感或离线的小任务，界面要处理「模型下载中」这个额外的加载状态。

</section>

<section class="deep-section">

### ○ AI 会怎么改变工作？

AI 产品会改变工作的分工方式。有研究尝试用真实职业任务评估模型能做到什么程度（例如 GDPval）。这个主题不影响实践，但会影响你判断产品该取代哪些工作、又该辅助哪些工作。

</section>

## 实践

理解路线（不写程序）：做完「先试一下」就可以跳到自我检查。

### 先试一下（约 10 分钟）

1. 回答约 400 个 token，每秒产生 40 个，之前先跑 2 秒搜索。不流式的话等多久才看到东西？前 2 秒画面该出现什么？

   <details class="hint">
   <summary>对照答案</summary>

   400 ÷ 40 = 10 秒，加上搜索共 12 秒才看到东西。照讲义做法：0.1–1 秒内先出现 `正在思考…`，接着是「正在搜索笔记」的工具卡片，2 秒后文字开始流式，画面一直有变化。

   </details>

2. 寄信工具执行到一半时用户按停止。卡片下一个状态是什么、写什么？前端、后端、下一轮 context 各该发生什么？

   <details class="hint">
   <summary>对照答案</summary>

   卡片进 `cancelling`，不能直接写「已取消」。后端停止产生事件、要求中止工具，确认工具已停止后，再用 operation ID（当成 idempotency key）查信寄了没；查到后才改成「已寄出」「未寄出」或「失败」，并写进下一轮的 context。

   </details>

### 必做：Agent 界面的四个状态问题

**目标**：做一个不依赖真实模型的 agent 前端，正确处理流式、工具调用、核准、中断四种状态。

**步骤**
1. 写一个假的 agent 后端：照预先写好的剧本，用 SSE 送出事件，包括文字片段、工具调用开始、工具调用结果、要求核准、执行结束、错误。事件格式可以自己定，也可以照 AG-UI 的事件类型。假后端另外提供一个端点，依工具调用 ID / idempotency key 查询工具的实际结果。如果你在 S6 LLM API 与应用基本功录过 record / replay fixtures，可以直接拿来用。
2. 准备 5 个剧本：(a) 正常回答，中间有 2 次工具调用；(b) 工具失败后 agent 改用别的方法；(c) 用户在寄信工具执行中按下停止，分两种结果：停止时已寄出、未寄出；(d) 高风险工具要求核准，用户拒绝；(e) 流式途中断线。
3. 前端用明确的状态机管理一次执行，每个工具有自己的卡片组件，依状态显示「执行中 / 取消中 / 完成 / 失败 / 已取消」；「取消中」要等查到工具的实际结果才转成其他状态；停止时还在等核准的工具直接标「已取消」。
4. 停止按钮要一路取消到后端：假后端收到取消后必须停止送事件，并在 log 记下「cancelled at event N」。
5. 每则 assistant 消息有赞 / 倒赞与一个可选的原因字段；送出的反馈事件要带 trace ID 与 message ID，写进本地的 `feedback.jsonl`。

**不写前端的版本**：步骤 1、2、4、5 不变，步骤 3 改成三件事：
- 状态机写成一个不依赖 UI 的类别：事件进、状态出，每个工具调用有自己的状态（执行中 / 取消中 / 完成 / 失败 / 已取消）。
- **剧本测试**：用 pytest（或 Vitest）写一个 client，直接连假后端的 SSE、驱动状态机跑完 5 个剧本，断言每个剧本的最终状态、每个工具调用的状态，以及没有任何工具停在「执行中」。剧本 (c) 由测试在指定事件后送出取消；剧本 (d) 由测试送出「拒绝」。
- **最小界面**：用 Gradio 或 Chainlit 接上同一个状态机，至少手动跑过剧本 (a)、(c)、(d)、(e)。Gradio 的 `gr.ChatInterface` 流式时会把送出钮换成停止钮，工具调用可以用 `gr.ChatMessage` 的 `metadata`（`title` 与 `status`：`pending` / `done`）显示；核准与拒绝用两个按钮。注意 Gradio 的停止只会停掉你的 generator，要确认 generator 结束时有关掉连往后端的流式，假后端才收得到取消。

**验收**
- 5 个剧本全部正确渲染（5/5），每个剧本附一张最终状态的截屏（(c) 已寄出、未寄出各一张）。
- 剧本 (c)：从按下停止到后端 log 出现取消记录 ≤ 500 ms（用浏览器 devtools 或后端时间戳记量）；停止后没有任何卡片仍显示「执行中」；假后端回复最终结果后没有工具停在「取消中」，且卡片显示的结果与假后端一致（已寄出、未寄出两种都要对）。
- 剧本 (d)：核准画面显示工具名称与完整参数；拒绝后 agent 收到「用户拒绝」的结果，而不是整个执行失败。
- 剧本 (e)：画面显示中断消息并提供重试，已收到的部分内容没有遗失。
- `feedback.jsonl` 中 100% 的反馈都有 trace ID 与 message ID。
- 不写前端的版本：
  - 「正确渲染」改成 5 个剧本测试全部通过（5/5）。
  - 截屏改成每个剧本的状态转移 log，手动跑过的剧本另附界面截屏。
  - (c) 的 500 ms 用测试送出取消的时间戳记和后端 log 相减；测试也要断言假后端回复最终结果后没有工具停在「取消中」，且工具状态与假后端的结果一致。
  - (d) 的核准内容与 (e) 的中断消息要出现在最小界面上，(e) 已收到的部分内容由测试断言没有遗失。

**提示**
- TypeScript：React + Vercel AI SDK 的 `useChat`（tool part 的 state 大致对应卡片状态；「取消中」与「已取消」要自己从 abort 与查到的实际结果推出），或直接用 `fetch` + `ReadableStream` + `AbortController` 自己写；状态机可以用 XState 或一个 reducer。
- Python：后端用 FastAPI 的 `StreamingResponse` 或 sse-starlette，注意在 client 断线时停止 generator；界面与测试见上面「不写前端的版本」。
- 卡住时：
  - 重读：[一个例子走完全程](#-一个例子走完全程)、[停止、错误、空结果怎么处理？](#-停止错误空结果怎么处理)（含「准备动手做」）
  - 延伸：Vercel AI SDK〈Generative User Interfaces〉、AG-UI 事件类型

**提醒**：选「不写前端的版本」的话，剧本测试与最小界面都要做。

<section class="deep-section">

### 进阶：系统项目 A17：你的系统的完整前端与易用性测试

**目标**：把你的系统做成两位真实用户能完成任务的界面，并让界面产生的反馈流进 eval 数据集（← S14 Agent evals、数据与优化）。

**步骤**

0. **先备：逐笔回答的不确定性信号**。A8 错误分析与 golden set 的 judge 是离线评估用的，前面的系统项目没有替每一笔线上回答产生不确定性信号；Claude 的 API 也不返回 logprobs。如果你还没有，先加一个：例如 self-consistency（同一题多跑 2–3 次，比对答案是否一致）、线上对每笔回答跑同一个 judge，或用引用覆盖率（有来源佐证的句子比例，← S9 检索与 RAG；有标引用不代表引用正确，先抽查 citation precision）。在 golden set 上确认这个信号的等级和正确率有关，再拿来显示。
1. 把必做题的状态机接到你真实的 agent（← S12 Agent loop 与 harness），每个工具都有对应的呈现组件，至少 2 个工具使用 generative UI（结构化的卡片，而不是 JSON 字符串）。
2. **引用**（← S9 检索与 RAG）：回答中的每个引用都能点开，跳到原始来源的对应段落；找不到来源的句子用不同样式标示。
3. **不确定性**（← S8 Evals 方法论）：依步骤 0 的信号，显示三个以下的等级；系统选择不回答（abstention）时说明原因。
4. **确认**：依 S10 工具与 MCP 的分级，或经 S16 安全与治理审核后标为高风险的动作，一律显示实际内容（收件人、diff 等）再让用户确认。
5. **反馈**：explicit（赞 / 倒赞 + 原因）与至少 2 种 implicit 信号（例如复制、编辑 AI 草稿、重新生成），全部带 trace ID 写进 trace store。
6. **Reviewer UI**：一个只给你自己用的页面，列出有负面反馈的 trace，可以标记失败类型，并一键导出到 eval 数据集（← S14 Agent evals、数据与优化）。
7. **记忆查看**（← S13 Memory 与个性化）：用户可以看到、编辑、删除系统记住的内容。
8. **易用性测试**：找 2 位用户，各给 3 个任务，请他们边做边说出想法（think-aloud）。记录每个任务是否完成、花多久、卡在哪里。修正最严重的 2 个问题后，请至少 1 位用户重测。

**验收**
- 2 份易用性测试记录，每份 ≥ 3 个任务，记录完成与否、时间、问题；修正前后至少 1 个任务的完成时间或成功率有比较。
- 测试期间产生的反馈事件 100% 能对应到 trace。
- 从 reviewer UI 导出 ≥ 10 个标注过的案例到 eval 数据集（← S14 Agent evals、数据与优化），并实际用那套 eval 跑过一次。
- 在任何状态按下停止：不再启动新工具；执行中的工具送出取消并进入 `cancelling`，查证后转成 `completed`、`cancelled` 或 `failed`；不留下「执行中」的组件（用 5 次随机时间点测试，5/5 通过，其中至少 1 次在寄信执行中按停止）。

以笔记助理为例：搜索笔记的结果显示成可点开的笔记卡片；「把这周的会议笔记整理成摘要寄给团队」会先显示草稿与收件人让用户确认；用户把 AI 草稿改了一半，这个编辑距离就是一笔 implicit 反馈。

**提示**
- TypeScript：Vercel AI SDK 或 CopilotKit（AG-UI 的第一方 client）；引用跳转可以用 URL fragment 或 Text Fragments。
- Python：这一题需要一个真正的前端。如果前端不是你的主力，先用 Vite 的 React 模板加 Vercel AI SDK 的 `useChat`（S6 LLM API 与应用基本功延伸阅读中的 Chatbot 示例几乎能直接用）；FastAPI 后端只要输出 AI SDK 的 [stream protocol](https://ai-sdk.dev/docs/ai-sdk-ui/stream-protocol)。没写过前端的话，要先补一些前端基本功。Reviewer UI 只给你自己用，Gradio 或 Streamlit 就够了。
- 卡住时：
  - 重读：[用户该信它几分？](#-用户该信它几分)、[怎么收集用户反馈？](#-怎么收集用户反馈)、[怎么知道界面好不好用？](#-怎么知道界面好不好用)
  - 延伸：Eugene Yan 的 Collect user feedback 段；Microsoft Guidelines for Human-AI Interaction 当检查清单

</section>

## 自我检查

1. 用自己的话解释：为什么 implicit 反馈比赞 / 倒赞多，却更难用？举一个你系统里的 implicit 信号，说明它可能被误读的情况。（理解路线：用笔记助理回答）

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：同一个行为有多种解读（复制可能是满意，也可能是要转贴抱怨），要抽 trace 对照才知道意思。**常见错法**：把「被复制」直接算成好评。**回读**：[怎么收集用户反馈？](#-怎么收集用户反馈)

   </details>

2. Generative UI 为什么通常是挑做好的组件、填 props，而不是让模型写 HTML？props 渲染前要做什么？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：事先做好的组件外观与行为可控；props 来自模型或工具输出，是不可信数据，渲染前要验证格式，Markdown 要 sanitize、不自动加载外部图片。**常见错法**：以为模型自己产生的内容可以直接渲染。**回读**：[工具结果怎么显示？](#-工具结果怎么显示)

   </details>

3. 你的 RAG 回答有一句话找不到来源。列出三种呈现方式，并说明你会选哪一种、为什么。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：高风险领域选逐句标示。**常见错法**：直接删掉，用户不知道内容被改过。**回读**：[用户该信它几分？](#-用户该信它几分)

   </details>

4. 一个主动提醒功能上线一周，用户对通知的点击率是 5%。你会先改什么？要看哪些数据再决定？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：先按通知类型与发送时间拆开，找出哪一类没人点，再决定合并、改时间或停掉。**常见错法**：直接全部改成每日摘要，没先看数据。**回读**：[主动通知怎么不烦人？](#-主动通知怎么不烦人)

   </details>

5. 不看讲义，替笔记助理的「把上周提到报税的笔记整理成清单」走一遍：列出每个状态下用户看到什么、能做什么，再写出搜索找到 0 则时画面应该怎么呈现。

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：每个状态都要有画面与可做的动作（至少能停止）；0 则时明确说「没找到」并给下一步，助理不硬写清单。**常见错法**：漏掉等待中或工具执行中的画面，或没给停止。**回读**：[一个例子走完全程](#-一个例子走完全程)

   </details>

6. 情境题：笔记助理每次执行平均跳出 6 个确认，用户几乎全部直接按核准。你会怎么重新设计？哪些动作还需要确认，确认卡上要显示什么？

   <details class="hint">
   <summary>提示</summary>

   **判断重点**：依风险分级只留不可复原或影响他人的动作，可复原的改成事后「复原」；确认卡显示实际内容（收件人、内文、diff），拒绝和核准一样容易。**常见错法**：只把确认卡做得更醒目，数量不变。**回读**：[什么时候该问用户？](#-什么时候该问用户)

   </details>

<section class="deep-section">

## 延伸阅读

讲义已经涵盖这一章需要的内容。下面的数据适合想看原始出处、现成框架的做法，或更多产品案例的人，都不是必读。

### 原则与设计模式

- [Eugene Yan: Patterns for Building LLM-based Systems & Products](https://eugeneyan.com/writing/llm-patterns/)（2023）— Defensive UX 与 Collect user feedback 两段是讲义这两节的原始出处，有更多产品实例。
- [applied-llms.org: What We've Learned From A Year of Building with LLMs](https://applied-llms.org/)（2024-06）— Strategic 段完整说明「the model isn't the product」与从小范围开始的理由。
- [Microsoft ai-agents-for-beginners L03: AI Agentic Design Principles](https://github.com/microsoft/ai-agents-for-beginners/tree/main/03-agentic-design-patterns) — 少数直接谈 agent UX 的教材，示例绑 Azure，原则通用。
- [Microsoft: Guidelines for Human-AI Interaction](https://www.microsoft.com/en-us/research/project/guidelines-for-human-ai-interaction/)（2019）— 完整的 18 条原则，可以当 UI 审核清单。
- [Nielsen Norman Group: Response Times: The 3 Important Limits](https://www.nngroup.com/articles/response-times-3-important-limits/) — 讲义 0.1 / 1 / 10 秒阈值的出处，说明每个阈值该给用户什么反馈。

### 官方文档与协定

- [Vercel AI SDK: Generative User Interfaces](https://ai-sdk.dev/docs/ai-sdk-ui/generative-user-interfaces) — 工具调用 → 组件的具体代码，以及 tool part 的各种 state。
- [AG-UI Overview](https://docs.ag-ui.com/introduction) — 事件类型一览，看完能知道 agent 前端要处理哪些状态；做必做题的假后端时可以照它定事件。
- [modelcontextprotocol/ext-apps（MCP Apps）](https://github.com/modelcontextprotocol/ext-apps)、[MCP-UI](https://mcpui.dev/) — MCP server 提供 UI 的标准与 SDK。

### 书与课程

- Chip Huyen《AI Engineering》（付费书）ch1（判断要不要做 AI 应用）、ch10（架构与用户反馈）；[配套 repo](https://github.com/chiphuyen/aie-book) 有摘要。
- [Stanford CS 224G](https://web.stanford.edu/class/cs224g/) — 创业导向，产品面讲次。
- [Stanford CS 329Z](https://cs329z.stanford.edu/) L19 Proactive Agents（12/2，幻灯片与视频已公开；编号依课程幻灯片文件名）— 主动式个人 agent、何时该主动、何时该等用户。

### 中文资源

- [台大 陈缊侬 ADL 2026](https://www.csie.ntu.edu.tw/~miulab/f115-adl/) — 繁中讲课；Human-AI Interaction 讲次。
- [iThome 2025〈AI 产品与架构设计之旅：从 0 到 1，再到 Day 2〉](https://ithelp.ithome.com.tw/users/20178352/ironman/8789) — 繁中；产品与架构实战（内容未逐篇审阅）。
- [iThome 2025〈前端工程师的AI应用开发实战：30天从Prompt到Production〉](https://ithelp.ithome.com.tw/users/20129072/ironman/8834) — 繁中；前端视角（内容未逐篇审阅）。

</section>
