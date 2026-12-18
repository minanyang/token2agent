# AGENTS.md

Read CONTRIBUTING.md first. Chapter authoring rules: the header comment in templates/stage.md.
English edition rules: templates/translation-en.md.

## Verify before claiming done

```sh
pnpm build && pnpm check:sources && pnpm check:links && pnpm check:zh-cn   # same gate as CI
pnpm check:html                                        # page metadata, JSON-LD, full name (GitHub Actions, with Lighthouse)
node --test scripts/*.test.mjs                         # script tests (analytics, changed URLs, zh-cn, git dates)
```

After each production deploy, `pnpm deploy:ci` runs `ooo smoke` against the live site; a failure there
means the deploy is live but broken (missing server-rendered text, a wrong redirect or status).

`check:html`, `smoke`, `indexnow` and `search-console` run `tools/ooo`, a vendored copy of a shared tool configured
by `ooo.config.json`. Don't edit `tools/ooo`; change the config, or the tool upstream and sync it again.

## Rules not obvious from the code

- Traditional Chinese is the root locale and the source text. Any change under `src/content/docs/` must update the
  matching page under `src/content/docs/en/`, or say explicitly that the English page is pending.
- `src/content/docs/zh-cn/` is generated: never edit it. After any change to a root-locale page, run `pnpm zh-cn` and
  commit the output with the source change.
- Don't run `pnpm deploy`. Cloudflare Workers Builds deploys on push to `main`.
- Keep heading anchors stable: other pages and `src/components/` link to them.
- `notes/` and `reports/` are local, git-ignored working material; never commit them.
- After changing the hero, chapter titles or roadmap groups, regenerate the media
  (see "Media previews" in CONTRIBUTING.md).
- Conversation may be in Chinese; code, commits and file names are English.
