---
title: Part II Applications
head:
  - tag: title
    content: 'LLM App Basics: APIs, Prompts, Evals (Part II) | Token2Agent'
description: Part II Applications (S6–S8) turns a single LLM API call into a reliable, testable feature, then uses evals to tell whether a change really made it better. What each chapter solves, what you can do after it, and what the notes assistant gains here.
---

Part II Applications (S6–S8) covers two things: connecting an LLM to your code reliably, and being able to measure whether it's any good. [S6 LLM APIs and Application Basics](/en/stages/s06-llm-api/) makes calls stream, cancel and retry correctly, and records the cost of each one. [S7 Prompts, Structured Output and Workflows](/en/stages/s07-prompting/) gets output in a fixed format and builds reliable features from fixed steps. [S8 Evals Methodology](/en/stages/s08-evals/) tells you whether the system actually improved after you changed a prompt or swapped a model.

Many needs are fully met by the end of this part. Every later chapter also builds on these three: changes to RAG, tools and agents are all judged with the method from S8.

:::note[This part]
**Prerequisites**: [S0 AI Systems Overview](/en/stages/s00-big-picture/) and the [Model Crash Course](/en/guide/app-first/#model-crash-course). You don't need [Part I Models](/en/parts/models/) (S1–S5) first.

**Next**: → [Part III Knowledge & Tools](/en/parts/knowledge-tools/) (S9–S11)
:::

## What each chapter solves

| Chapter | The problem | After the lecture you can |
|---|---|---|
| [S6 LLM APIs and Application Basics](/en/stages/s06-llm-api/) | How to connect a model to your code reliably | Explain why multi-turn cost adds up, which errors to retry, and how an idempotency key prevents repeated side effects |
| [S7 Prompts, Structured Output and Workflows](/en/stages/s07-prompting/) | How to get stable, parseable output | Write a need as "system prompt + user message" plus a JSON schema, and pick the right one of five workflows |
| [S8 Evals Methodology](/en/stages/s08-evals/) | How to know the system really got better | Compute TPR and TNR from a human-vs-judge table, and work out a 95% confidence interval for a pass rate by hand |

## What to remember from this part

- The model doesn't remember the previous turn. With S6's stateless calls, each call carries the earlier conversation, so longer chats cost more.
- Once the model outputs fixed fields, your code still has to check them; the right format doesn't mean the right content (S7).
- If the steps can be fixed in advance, you don't need an agent; make it work with a fixed flow first (S7).
- Scores move from question to question, so a difference between two versions only counts if it's bigger than that noise (S8).

## What the notes assistant gains here

The whole roadmap uses one running example: a notes assistant that stores a user's Markdown notes, answers questions about them, searches them and creates new ones.

- **S6**: it streams answers, can be cancelled mid-way, and retries 429 / 5xx errors correctly; every call records tokens, cost and latency.
- **S7**: instructions are kept separate from note content, and a JSON schema gives it output with fixed fields; prompts are versioned.
- **S8**: its real traces are sorted into counted failure categories, and each failure gets a pass / fail check.

## Where the system project gets to

The system project starts here: in S6 you pick an application you care about, and each later chapter adds one capability to it. This part's three steps are **A6 Streaming Chat and Traces**, **A7 Structured Output and Workflows** and **A8 Error Analysis and Golden Set**. The system project is the advanced exercise; you can finish the whole roadmap with only the core exercises. What each step adds is in the [System Project](/en/projects/system-thread/#what-each-chapter-adds).
