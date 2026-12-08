---
# Generated from src/content/docs/reference/concepts.md by scripts/zh-cn.mjs. Do not edit.
title: 概念索引
head:
  - tag: title
    content: AI/LLM 概念索引：每个概念在哪一章首次教｜Token2Agent
description: AI/LLM 学习路线的概念对照表：从 backprop、attention、KV cache 到 RAG、MCP 与 agent evals，每个概念在哪一章首次教、在哪些章深化，以及应用路线先在模型速成概览哪些概念。
sidebar:
  order: 3
---

每个概念由一章首次介绍，其他章再进一步说明。应用路线不要求先读 Part I，需要的概念会先在[模型速成](/zh-cn/guide/app-first/#模型速成)概览，下表也会标明。各章用「（← S2 Transformer 与 decoding）」标记概念来源，用「（→ S16 安全与治理）」标记之后深入说明的章节。

想找某个概念，可以先查下表。连锁律、softmax、对数图、标准误、bootstrap 与 cosine 相似度等工具，另外整理在[数学补给](/zh-cn/guide/math-refresher/)，相关列也附有对应小节。术语的一句话定义见[术语表](/zh-cn/reference/glossary/)。章名前的代号读法见[代号怎么读](/zh-cn/guide/how-to-use/#代号怎么读)。

## 模型

| 概念 | 首次教 | 深化 |
|---|---|---|
| Backprop、optimizer、初始化与归一化（[数学补给：连锁律](/zh-cn/guide/math-refresher/#连锁律与-backprop)） | [S1 神经网络基础](/zh-cn/stages/s01-neural-networks/) | [S3 Pretraining 与 scaling](/zh-cn/stages/s03-pretraining/) |
| 实验追踪（W&B） | [S1 神经网络基础](/zh-cn/stages/s01-neural-networks/) | — |
| Perplexity（[数学补给：对数尺度](/zh-cn/guide/math-refresher/#对数尺度与-loglog-图)） | [S1 神经网络基础](/zh-cn/stages/s01-neural-networks/) | [S3 Pretraining 与 scaling](/zh-cn/stages/s03-pretraining/)、[S5 推论与 serving](/zh-cn/stages/s05-inference/) |
| Word embedding（word2vec） | [S1 神经网络基础](/zh-cn/stages/s01-neural-networks/)（○） | — |
| Tokenization / BPE | [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)（应用路线：模型速成先概览） | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)（token 计价） |
| Attention、Transformer block | [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/) | [S5 推论与 serving](/zh-cn/stages/s05-inference/) |
| Causal mask（拿掉它时训练与生成会怎样） | [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/) | — |
| Decoding / sampling（temperature、top-p；[数学补给：softmax](/zh-cn/guide/math-refresher/#logitssoftmax-与-temperature)） | [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/) | [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)、[S5 推论与 serving](/zh-cn/stages/s05-inference/)、[S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)、[S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) |
| [Sampling 参数的限制](/zh-cn/stages/s06-llm-api/#sampling-参数的限制)（部分 API 不接受 temperature、top_p、top_k） | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)（[S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)、[S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/) 与模型速成先提及并连到这里） | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)、[S11 Context engineering](/zh-cn/stages/s11-context-engineering/) |
| RoPE、GQA / MLA、MoE | [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/) | [S5 推论与 serving](/zh-cn/stages/s05-inference/) |
| MoE 的计算量与内存（计算看激活参数、内存看总参数） | [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/) | — |
| Resource accounting（参数、FLOPs、内存） | [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/) | [S3 Pretraining 与 scaling](/zh-cn/stages/s03-pretraining/)、[S5 推论与 serving](/zh-cn/stages/s05-inference/) |
| 量化概念 | [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/) | [S5 推论与 serving](/zh-cn/stages/s05-inference/)（实践）、[S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)（GGUF / 本地模型）、[S18 部署与架构](/zh-cn/stages/s18-deployment/) |
| 多模态架构 | [S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)（○） | [S9 检索与 RAG](/zh-cn/stages/s09-rag/)（文档解析）、[S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/)（computer use） |
| 数据工程（过滤、去重、PII） | [S3 Pretraining 与 scaling](/zh-cn/stages/s03-pretraining/) | [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)（合成数据） |
| Scaling laws、emergence（[数学补给：log–log 图](/zh-cn/guide/math-refresher/#对数尺度与-loglog-图)） | [S3 Pretraining 与 scaling](/zh-cn/stages/s03-pretraining/) | — |
| 并行化训练 | [S3 Pretraining 与 scaling](/zh-cn/stages/s03-pretraining/) | — |
| SFT、LoRA | [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/) | [S9 检索与 RAG](/zh-cn/stages/s09-rag/)（embedding 微调） |
| Chat template | [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)（应用路线：模型速成先概览） | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)（工具调用的原始样子） |
| RL 基础、RLHF、DPO（含 DPO 的限制：离线学习、缺少探索） | [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/) | [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)（agentic RL） |
| GRPO / RLVR、reasoning model | [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/) | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)（应用端使用） |
| Test-time compute、verifier | [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/) | [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) |
| Reward hacking、sycophancy | [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/) | [S13 Memory 与个性化](/zh-cn/stages/s13-memory/)（个性化迎合）、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)（优化钻漏洞） |
| 合成数据与蒸馏 | [S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/) | [S8 Evals 方法论](/zh-cn/stages/s08-evals/)、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)（router 蒸馏） |
| GPU 心智模型 | [S5 推论与 serving](/zh-cn/stages/s05-inference/) | [S18 部署与架构](/zh-cn/stages/s18-deployment/) |
| Prefill / decode、KV cache | [S5 推论与 serving](/zh-cn/stages/s05-inference/)（[S0 AI 系统概观](/zh-cn/stages/s00-big-picture/)、模型速成先概览） | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)、[S11 Context engineering](/zh-cn/stages/s11-context-engineering/)、[S18 部署与架构](/zh-cn/stages/s18-deployment/) |
| Continuous batching、PagedAttention | [S5 推论与 serving](/zh-cn/stages/s05-inference/) | [S18 部署与架构](/zh-cn/stages/s18-deployment/) |
| TTFT / TPOT / goodput | [S5 推论与 serving](/zh-cn/stages/s05-inference/) | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)（量 TTFT）、[S18 部署与架构](/zh-cn/stages/s18-deployment/) |
| Prompt caching（KV prefix 重用） | [S5 推论与 serving](/zh-cn/stages/s05-inference/)（应用路线：模型速成先概览） | [S11 Context engineering](/zh-cn/stages/s11-context-engineering/)（怎么排序才能命中缓存；应用路线在这一章学完整用法）、[S18 部署与架构](/zh-cn/stages/s18-deployment/) |
| Constrained decoding 机制 | [S5 推论与 serving](/zh-cn/stages/s05-inference/) | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) |
| 加速分类（FlashAttention、speculative decoding） | [S5 推论与 serving](/zh-cn/stages/s05-inference/) | — |

## 应用

| 概念 | 首次教 | 深化 |
|---|---|---|
| Messages / roles、token 计价 | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) | [S8 Evals 方法论](/zh-cn/stages/s08-evals/)（成本会计） |
| Streaming（SSE、partial JSON） | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) | [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/) |
| Retry、rate limit、idempotency | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)、[S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/) |
| 取消与中断 | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) | [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/) |
| Reasoning model 的应用端使用（thinking budget、interleaved thinking） | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)、[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) |
| 反馈收集（最小版：赞 / 倒赞） | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) | [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)、[S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/) |
| 本地与小模型 | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) | [S18 部署与架构](/zh-cn/stages/s18-deployment/) |
| [Ollama 的 context 长度](/zh-cn/stages/s06-llm-api/#ollama-的-context-长度)（默认可能只有 4K，超过时丢掉较早的内容） | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)（[S5 推论与 serving](/zh-cn/stages/s05-inference/) 先提及并连到这里） | 之后各章用本地模型的提示都连到这里 |
| Tracing（OpenTelemetry GenAI） | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) | [S8 Evals 方法论](/zh-cn/stages/s08-evals/)、[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) |
| 测试非确定性程序 | [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/) | [S8 Evals 方法论](/zh-cn/stages/s08-evals/) |
| Prompt 结构、few-shot、CoT | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) | — |
| Prompt sensitivity | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) | — |
| Structured output、function calling | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) | [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/)、[S13 Memory 与个性化](/zh-cn/stages/s13-memory/)（记忆提取） |
| Prompt as code、跨模型迁移 | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) | [S18 部署与架构](/zh-cn/stages/s18-deployment/) |
| 五种 workflow 模式 | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)、[S15 Multi-agent](/zh-cn/stages/s15-multi-agent/)（orchestrator-worker）、[S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |
| 多模态输入（图片、PDF 直接喂模型） | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)（○） | [S9 检索与 RAG](/zh-cn/stages/s09-rag/) |
| 错误分析（open / axial coding） | [S8 Evals 方法论](/zh-cn/stages/s08-evals/) | [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)、[S15 Multi-agent](/zh-cn/stages/s15-multi-agent/)（MAST 失败分类） |
| LLM-as-judge 与校准 | [S8 Evals 方法论](/zh-cn/stages/s08-evals/) | [S13 Memory 与个性化](/zh-cn/stages/s13-memory/)（A13 分层记忆第 0 步的 pairwise judge，用于个性化评估）、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)（agent-as-judge） |
| Capability vs regression eval、pass@k / pass^k | [S8 Evals 方法论](/zh-cn/stages/s08-evals/) | [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/)、[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)、[S18 部署与架构](/zh-cn/stages/s18-deployment/) |
| Benchmark 污染与 construct validity | [S8 Evals 方法论](/zh-cn/stages/s08-evals/) | [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) |
| Error bars、bootstrap 信赖区间（[数学补给：标准误](/zh-cn/guide/math-refresher/#平均变异数与标准误)、[bootstrap](/zh-cn/guide/math-refresher/#bootstrap-信赖区间)；S4 Post-training 与 reasoning 先用一次） | [S8 Evals 方法论](/zh-cn/stages/s08-evals/) | [S9 检索与 RAG](/zh-cn/stages/s09-rag/)、[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)、[S18 部署与架构](/zh-cn/stages/s18-deployment/) |
| 样本数规划（检定力） | [S8 Evals 方法论](/zh-cn/stages/s08-evals/)（○） | — |
| 多重比较（Bonferroni） | [S8 Evals 方法论](/zh-cn/stages/s08-evals/)（○） | — |
| 标注者一致性（Cohen's κ） | [S8 Evals 方法论](/zh-cn/stages/s08-evals/)（○） | — |
| 成本会计（每任务成本、预算） | [S8 Evals 方法论](/zh-cn/stages/s08-evals/) | [S13 Memory 与个性化](/zh-cn/stages/s13-memory/)、[S15 Multi-agent](/zh-cn/stages/s15-multi-agent/) |
| 不确定性（logprobs、calibration） | [S8 Evals 方法论](/zh-cn/stages/s08-evals/) | [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/)（A17 完整前端第 0 步的逐笔不确定性信号与呈现）、[S18 部署与架构](/zh-cn/stages/s18-deployment/)（cascade） |
| 校准指标（ECE、Brier score） | [S8 Evals 方法论](/zh-cn/stages/s08-evals/)（○） | — |
| 文档解析、OCR | [S9 检索与 RAG](/zh-cn/stages/s09-rag/) | — |
| Embedding、vector search、hybrid、rerank（[数学补给：cosine 相似度](/zh-cn/guide/math-refresher/#内积与-cosine-相似度)） | [S9 检索与 RAG](/zh-cn/stages/s09-rag/) | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)（与 agentic search 比较） |
| Retrieval eval vs generation eval | [S9 检索与 RAG](/zh-cn/stages/s09-rag/) | — |
| Long context vs RAG | [S9 检索与 RAG](/zh-cn/stages/s09-rag/) | [S11 Context engineering](/zh-cn/stages/s11-context-engineering/)、[S13 Memory 与个性化](/zh-cn/stages/s13-memory/)（记忆基准线） |
| Prompt vs RAG vs 微调的决策 | [S9 检索与 RAG](/zh-cn/stages/s09-rag/)（模型速成先概览微调能做什么） | [S11 Context engineering](/zh-cn/stages/s11-context-engineering/) |
| Text2SQL | [S9 检索与 RAG](/zh-cn/stages/s09-rag/)（○） | — |
| 间接 prompt injection 🔒 | [S9 检索与 RAG](/zh-cn/stages/s09-rag/) | [S13 Memory 与个性化](/zh-cn/stages/s13-memory/)、[S16 安全与治理](/zh-cn/stages/s16-security/) |
| 工具设计与风险分级 | [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)、[S16 安全与治理](/zh-cn/stages/s16-security/)、[S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/)（确认界面） |
| MCP（transports、auth） | [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) | [S16 安全与治理](/zh-cn/stages/s16-security/)（供应链）、[S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/)（MCP Apps） |
| stdio MCP server（必做；带 OAuth 的 HTTP 版在进阶） | [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) | — |
| Tool search / deferred loading | [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) | [S11 Context engineering](/zh-cn/stages/s11-context-engineering/) |
| Code execution 作为工具接口 | [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) | — |
| Agent-computer interface（ACI） | [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) | [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |
| Sandbox、egress 🔒 | [S10 工具与 MCP](/zh-cn/stages/s10-tools-mcp/) | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)、[S16 安全与治理](/zh-cn/stages/s16-security/) |
| Context 预算与失效模式 | [S11 Context engineering](/zh-cn/stages/s11-context-engineering/) | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)、[S15 Multi-agent](/zh-cn/stages/s15-multi-agent/) |
| Progressive disclosure | [S11 Context engineering](/zh-cn/stages/s11-context-engineering/) | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)（skills） |

## Agent 系统

| 概念 | 首次教 | 深化 |
|---|---|---|
| Compound AI、augmented LLM、workflow vs agent | [S0 AI 系统概观](/zh-cn/stages/s00-big-picture/) | [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)、[S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/)、[S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |
| Agent 分级 Level 0–4 | [S0 AI 系统概观](/zh-cn/stages/s00-big-picture/) | — |
| Agent loop、ReAct（S0 AI 系统概观先以 mini-SWE-agent 概览） | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) | [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |
| Harness 组件 | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) | [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)（ablation）、[S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |
| 权限模式、hooks 🔒 | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) | [S16 安全与治理](/zh-cn/stages/s16-security/) |
| 停止条件、升级给人、HITL | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) | [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |
| Checkpoint / resume | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) | [S18 部署与架构](/zh-cn/stages/s18-deployment/)（durable execution）、[S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |
| Compaction、context reset、sub-agent 隔离 | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) | [S13 Memory 与个性化](/zh-cn/stages/s13-memory/)、[S15 Multi-agent](/zh-cn/stages/s15-multi-agent/)（sub-agent 隔离）、[S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |
| Skills | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) | [S13 Memory 与个性化](/zh-cn/stages/s13-memory/)（程序性记忆）、[S16 安全与治理](/zh-cn/stages/s16-security/)（供应链） |
| Agentic search | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) | [S15 Multi-agent](/zh-cn/stages/s15-multi-agent/) |
| Long-running patterns（initializer / worker、generator–evaluator） | [S12 Agent loop 与 harness](/zh-cn/stages/s12-agent-harness/) | — |
| Memory 类型与阶层 | [S13 Memory 与个性化](/zh-cn/stages/s13-memory/) | — |
| 个性化 | [S13 Memory 与个性化](/zh-cn/stages/s13-memory/) | [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/)（界面） |
| Memory poisoning 🔒 | [S13 Memory 与个性化](/zh-cn/stages/s13-memory/) | [S16 安全与治理](/zh-cn/stages/s16-security/) |
| Trajectory eval、模拟用户 | [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) | [S15 Multi-agent](/zh-cn/stages/s15-multi-agent/)、[S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |
| Infra noise、benchmark hygiene | [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) | [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |
| Prompt 优化（DSPy、GEPA） | [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) | — |
| 路由决定记录与 router 蒸馏（← [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) 的 routing workflow） | [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) | [S18 部署与架构](/zh-cn/stages/s18-deployment/)（模型路由） |
| Data flywheel | [S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) | [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/)（反馈界面） |
| Multi-agent 架构与 token 经济 | [S15 Multi-agent](/zh-cn/stages/s15-multi-agent/) | [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |
| Deep research 架构 | [S15 Multi-agent](/zh-cn/stages/s15-multi-agent/) | [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |
| Workspace / worktree 隔离 | [S15 Multi-agent](/zh-cn/stages/s15-multi-agent/) | — |

## 可信、产品、上线

| 概念 | 首次教 | 深化 |
|---|---|---|
| Lethal trifecta、威胁建模 | [S16 安全与治理](/zh-cn/stages/s16-security/) | [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/)（审核） |
| 结构性防御设计模式 | [S16 安全与治理](/zh-cn/stages/s16-security/) | — |
| Guardrails、approval fatigue | [S16 安全与治理](/zh-cn/stages/s16-security/) | [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/) |
| 数据治理与法规 | [S16 安全与治理](/zh-cn/stages/s16-security/) | — |
| Agentic UX、generative UI | [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/) | — |
| 反馈设计 | [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/) | — |
| Proactive agents | [S17 产品与 AI UX](/zh-cn/stages/s17-ai-ux/) | [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |
| 模型路由与 cascade（← [S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/) 的 routing workflow；[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/) 的 router 蒸馏） | [S18 部署与架构](/zh-cn/stages/s18-deployment/) | — |
| Evals 把关的 CI/CD、canary | [S18 部署与架构](/zh-cn/stages/s18-deployment/) | — |
| 多租户隔离 | [S18 部署与架构](/zh-cn/stages/s18-deployment/) | — |
| Gateway、cache（exact / semantic；prompt caching ← S5 推论与 serving） | [S18 部署与架构](/zh-cn/stages/s18-deployment/) | — |
| Durable execution | [S18 部署与架构](/zh-cn/stages/s18-deployment/) | [S19 真实 agent 系统与毕业专题](/zh-cn/stages/s19-capstone/) |
