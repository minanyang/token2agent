---
title: Part V Production
head:
  - tag: title
    content: 'Shipping AI Apps: Security, UX, Deploy (Part V) | Token2Agent'
description: Part V Production (S16–S18) covers what a demo still lacks before real users touch it — an architecture that contains prompt injection, an interface people trust and can stop, and the isolation, cost and release process for many users.
---

Part V Production (S16–S18) covers what's still missing between a working demo and real users. [S16 Security and Governance](/en/stages/s16-security/) explains when an agent can be hijacked by text it reads, and why you contain that with architectural limits rather than detection. [S17 Product and AI UX](/en/stages/s17-ai-ux/) builds an interface users can understand, stop and correct. [S18 Deployment and Architecture](/en/stages/s18-deployment/) handles data isolation, cost, capacity and the release process once many people use the system.

This part keeps reusing earlier work. The 🔒 checkpoints from S9 Retrieval and RAG, S10 Tools and MCP and S13 Memory and Personalization are reviewed together in S16. The evals and traces from S14 Agent Evals, Data and Optimization are what S16 uses to measure defenses and what S18 uses to gate releases.

:::note[This part]
**Prerequisites**: [Part IV Agents](/en/parts/agents/) (S12–S15), especially [S12 The Agent Loop and Harness](/en/stages/s12-agent-harness/) and [S14 Agent Evals, Data and Optimization](/en/stages/s14-agent-evals/). S17 Product and AI UX is the exception: you can do its core exercise early, right after [S6 LLM APIs and Application Basics](/en/stages/s06-llm-api/); see the start of that chapter for details.

**Next**: → [S19 Real Agent Systems and the Capstone](/en/stages/s19-capstone/)
:::

## What each chapter solves

| Chapter | The problem | After the lecture you can |
|---|---|---|
| [S16 Security and Governance](/en/stages/s16-security/) | When an agent can be hijacked, and how to limit the damage | Look at an agent's flow, say whether it has all three conditions of the lethal trifecta, and explain why detection-based defenses can't guarantee safety |
| [S17 Product and AI UX](/en/stages/s17-ai-ux/) | What makes an AI interface people dare to use | Judge whether a need should use AI at all, and sketch the screens of one agent run (streaming, tool status, stop, confirmation, citations) |
| [S18 Deployment and Architecture](/en/stages/s18-deployment/) | What a demo lacks before many people use it | Follow a request through every check in the gateway, and work out the monthly cost from unit prices and usage |

## What to remember from this part

- When an agent can read outside content, touch private data and send data out, a single piece of text can hijack it (S16).
- What works is an architectural limit, such as fixing the recipient in advance so nothing the agent reads can change it (S16).
- Save confirmations for actions that can't be undone; ask too often and users click through without reading (S17).
- Changing a prompt is a release too: pass the evals first, roll out to a few users first, and be able to roll back at once (S18).

## What the notes assistant gains here

- **S16**: the email recipient is fixed in advance, so whatever a note or web page says, it can't change who the email goes to.
- **S17**: users always see what it's doing and can press stop; if an email send is stopped mid-way, it first checks whether the email went out before telling the user.
- **S18**: it opens up to 100 users. Each user's data and quota are separated by code, simple questions go to a cheaper small model, and prompt changes pass the evals before release.

## Where the system project gets to

This part's three steps are **A16 Security Attack, Defense and Governance**, **A17 Complete Frontend** and **A18 Multi-user Deployment**. After A18 your system can serve many users; [S19 Real Agent Systems and the Capstone](/en/stages/s19-capstone/) then extends it into an always-on agent for the capstone. What each step adds is in the [System Project](/en/projects/system-thread/#what-each-chapter-adds).
