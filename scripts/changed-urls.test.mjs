import test from 'node:test';
import assert from 'node:assert/strict';
import { changedUrls, sitemapLocs } from './changed-urls.mjs';

test('changed lecture pages map to their URLs in every edition', () => {
	assert.deepEqual(
		changedUrls(['src/content/docs/stages/s09-rag.md', 'src/content/docs/zh-cn/stages/s09-rag.md', 'src/content/docs/en/index.mdx', 'src/content/docs/index.mdx']),
		['https://token2agent.com/stages/s09-rag/', 'https://token2agent.com/zh-cn/stages/s09-rag/', 'https://token2agent.com/en/', 'https://token2agent.com/'],
	);
});

test('a shared file means every page; scripts and docs alone mean none', () => {
	for (const file of ['src/components/Head.astro', 'astro.config.mjs', 'worker/index.ts', 'public/og.png']) assert.equal(changedUrls([file]), 'all', file);
	assert.deepEqual(changedUrls(['scripts/worker-log.mjs', 'README.md', 'AGENTS.md']), []);
});

test('sitemap locations are read and unescaped', () => {
	const xml = '<urlset><url><loc>https://token2agent.com/</loc></url><url><loc>https://token2agent.com/a?b=1&amp;c=2</loc></url></urlset>';
	assert.deepEqual(sitemapLocs(xml), ['https://token2agent.com/', 'https://token2agent.com/a?b=1&c=2']);
});
