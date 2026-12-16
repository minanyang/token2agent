---
title: Part IV Agents
head:
  - tag: title
    content: 'AI Agent Tutorial: Loop, Memory, Evals (Part IV) | Token2Agent'
description: Part IV Agents (S12–S15) starts with a hand-written agent loop, then adds memory across sessions, evaluation of whole execution trajectories, and a test of when multiple agents are worth it. What each chapter solves and what the notes assistant gains here.
---

Part IV Agents (S12–S15) covers the parts you need to go from "the model answers a question" to "the model decides the next step itself". [S12 The Agent Loop and Harness](/en/stages/s12-agent-harness/) hand-writes the loop, with no framework: the model decides, your code executes, and the result goes back in. It then adds permissions, stop conditions and error handling. [S13 Memory and Personalization](/en/stages/s13-memory/) lets the agent remember what it should across sessions. [S14 Agent Evals, Data and Optimization](/en/stages/s14-agent-evals/) evaluates both the task outcome and the whole execution trajectory. [S15 Multi-agent Systems](/en/stages/s15-multi-agent/) decides which tasks are worth splitting across several agents.

Not every need calls for an agent. The rule from [S7 Prompts, Structured Output and Workflows](/en/stages/s07-prompting/) still holds here: if the steps can be fixed in advance, use a fixed workflow. Let the model choose inside a loop only when the next step really depends on what happens.

:::note[This part]
**Prerequisites**: [Part III Knowledge & Tools](/en/parts/knowledge-tools/) (S9–S11) and [S8 Evals Methodology](/en/stages/s08-evals/).

**Next**: → [Part V Production](/en/parts/production/) (S16–S18)
:::

## What each chapter solves

| Chapter | The problem | After the lecture you can |
|---|---|---|
| [S12 The Agent Loop and Harness](/en/stages/s12-agent-harness/) 🔒 | How to write an agent loop that's safe and reliable | Fill in a trace table for an agent loop: what the model decides each turn, what the harness does, and which stop condition ends it |
| [S13 Memory and Personalization](/en/stages/s13-memory/) 🔒 | What an agent should remember, and how it forgets | Sort the information in a conversation into four kinds of memory (or decide not to keep it), and point out how memory can be poisoned and at least one defense |
| [S14 Agent Evals, Data and Optimization](/en/stages/s14-agent-evals/) | How to evaluate an agent whose results vary every run | Say why a benchmark score might be misleading when you read one |
| [S15 Multi-agent Systems](/en/stages/s15-multi-agent/) | When multiple agents are worth it | Give the case for one agent and for several on a given need, and judge whether its subtasks can run independently in parallel |

## What to remember from this part

- An agent is just a loop: the model decides the next step and your code executes it, until the task is done or it should stop (S12).
- High-risk actions always ask a human first, enforced by code, not written into the prompt (S12).
- Every memory must trace back to its source; when a user asks for deletion, it must really stop being used (S13).
- An agent's results vary, so each question runs several times; a higher score must also hold up on questions that weren't used for tuning (S14).
- One agent is the default; keep multiple agents only if they clearly beat one in evaluation (S15).

## What the notes assistant gains here

- **S12**: it completes multi-step tasks on its own; every tool has defined behavior in plan / ask / auto modes, and it always asks before sending an email.
- **S13**: it remembers preferences the user stated, such as "answer in bullet points", so they don't repeat them every week; the user can ask for a memory to be deleted.
- **S14**: each question runs several times; outcomes are checked first, then trajectories, to find the step that fails most.
- **S15**: independent work, such as looking up three cities separately, is tried with several agents and compared with one agent on quality and token cost.

## Where the system project gets to

This part's four steps are **A12 Hand-written Harness**, **A13 Layered Memory**, **A14 Agent Evals and Optimization** and **A15 Multi-agent Experiment**. A13 includes a 🔒 memory poisoning test; A15 keeps a multi-agent design only if it beats a single agent in evaluation. What each step adds is in the [System Project](/en/projects/system-thread/#what-each-chapter-adds).
