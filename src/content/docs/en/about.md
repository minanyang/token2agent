---
title: About This Site
head:
  - tag: title
    content: 'About Token2Agent: Who Wrote It and How | Token2Agent'
description: 'Who writes Token2Agent and how the lectures are made: what AI drafts and translates, how facts are checked, how example numbers are labelled, and how to report a mistake.'
sidebar:
  order: 4
---

## Who wrote it?

Token2Agent is planned and maintained by Min-An Yang (GitHub: minanyang), a software engineer. The roadmap turns the order, examples and exercises the author put together while learning LLM application and agent development into lectures. The site's source and its full change history are public in the [GitHub repo](https://github.com/minanyang/token2agent).

## How is the content made?

The lectures are written with heavy AI assistance. The split:

- **The author decides** the route and each chapter's scope, which chapter first teaches each concept, the exercise specs and acceptance criteria, and reviews and decides what goes on the site.
- **AI assists** with first drafts, rewrites and the English translation. Anthropic's Claude produces them following the writing rules in the repo (`templates/stage.md`, `templates/translation-en.md`), and the author edits the result. Commits in the repo mark the parts co-written with AI.
- **Automatic conversion**: the Simplified Chinese edition is converted from the Traditional Chinese source with OpenCC.

How facts are checked:

- Facts, numbers and formulas are checked against dated sources, all listed in [Sources](/en/reference/sources/). Fast-moving claims such as API behaviour, prices and spec versions state the date they were checked.
- In November 2026 an external reviewer read the course, which led to fixes in statistics, exercise specs and some technical details.
- In December 2026 the whole site was checked against Google's published content self-assessment questions (also with AI assistance), and outdated content and citations were updated.

## Why use AI?

Twenty chapters in three languages, with vendor APIs and specs that change quickly, are hard for one person to write and keep current alone. AI keeps drafting, translation and claim-by-claim checking manageable; the author makes the trade-offs and the final call.

## What should readers know?

- Most token counts, prices, latencies and dataset sizes in the chapters' worked examples are assumed values chosen to explain an idea. The text labels them as illustrative or assumed; they are not measurements.
- Some required exercises end with a "Test run" block: Claude Code wrote and ran the code to the exercise's spec on the author's computer, and the author checked the results. These are real measurements, but only for the date, model and hardware stated in the block.
- Cited sources keep their original dates and caveats; sources with a bias (such as a vendor's own docs) are marked in Sources.

## Found a mistake?

Open a [GitHub issue](https://github.com/minanyang/token2agent/issues) naming the page and section, what you believe is correct, and a source. Small typos can go straight to a pull request.

Lecture content is licensed under CC BY-NC-SA 4.0; see the footer.
