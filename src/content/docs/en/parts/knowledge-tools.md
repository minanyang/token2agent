---
title: Part III Knowledge & Tools
head:
  - tag: title
    content: 'RAG, MCP and Context Engineering (Part III) | Token2Agent'
description: Part III Knowledge & Tools (S9–S11) lets a model read your data, call tools to act, and decides what goes into the context on each call. What each chapter solves, the two security checkpoints, and what the notes assistant gains here.
---

Part III Knowledge & Tools (S9–S11) covers two things a model can't do on its own: read data it never learned, and actually take actions. [S9 Retrieval and RAG](/en/stages/s09-rag/) lets the model answer from your documents and cite its sources. [S10 Tools and MCP](/en/stages/s10-tools-mcp/) lets it call tools and uses MCP to connect those tools to different applications. [S11 Context Engineering](/en/stages/s11-context-engineering/) decides what goes into each call, how much of each part, and in what order.

This is also where security problems begin. Once a system reads documents other people wrote and calls tools with side effects, text hidden in a document can be executed as an instruction. S9 and S10 each have a 🔒 security checkpoint.

:::note[This part]
**Prerequisites**: [Part II Applications](/en/parts/applications/) (S6–S8), especially [S8 Evals Methodology](/en/stages/s08-evals/): every change in this part is judged with it.

**Next**: → [Part IV Agents](/en/parts/agents/) (S12–S15)
:::

## What each chapter solves

| Chapter | The problem | After the lecture you can |
|---|---|---|
| [S9 Retrieval and RAG](/en/stages/s09-rag/) 🔒 | How a model answers from your documents | Compute cosine similarity, top-k, Recall@k and MRR by hand, and decide whether a need calls for long context, RAG or fine-tuning |
| [S10 Tools and MCP](/en/stages/s10-tools-mcp/) 🔒 | How a model takes actions | Draw the round trip of one tool call, explain which part MCP's host / client / server each handle, and give every tool a risk level |
| [S11 Context Engineering](/en/stages/s11-context-engineering/) | What to put into each call | List the parts of a call's context and their order, and say which part to cut first when you're over budget |

## What to remember from this part

- When RAG answers wrong, check the two halves separately: it didn't find the right passage, or it found it and used it badly (S9).
- The model only says which tool to use and with what arguments; your code always does the actual work (S10).
- Actions that need a human's confirmation must be blocked by code, not just by the prompt (S10).
- More isn't always better: a context that's too long gets skimmed and distracted, and nothing reports an error (S11).

## What the notes assistant gains here

- **S9**: instead of loading the latest notes every time, it includes only the few passages relevant to the question and cites them in the answer.
- **S10**: it can search, create notes, clip web pages and draft emails; it always asks the user before sending an email.
- **S11**: the system prompt, tool definitions, retrieved passages and conversation history each get a budget, and the parts that never change go first so prompt caching applies.

## Where the system project gets to

This part's three steps are **A9 RAG with Citations**, **A10 Toolset and MCP Server** and **A11 Context Builder**. A9 and A10 also include two 🔒 checks: a test for injection embedded in documents, and an allowlist for the tools' outbound connections. What each step adds is in the [System Project](/en/projects/system-thread/#what-each-chapter-adds).
