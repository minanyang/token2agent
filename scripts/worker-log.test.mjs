import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from './worker-log.mjs';

const claude = 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)';

test('the Worker log is summed by what was served and by agent', () => {
	const s = summarize({
		served: [
			{ served: 'page', wants: '', category: '', n: 50 },
			{ served: 'markdown', wants: 'markdown', category: 'AI Crawler', n: 6 },
			{ served: 'page', wants: 'markdown', category: '', n: 1 },
			{ served: 'redirect', wants: '', category: '', n: 3 },
		],
		markdown: [
			{ ua: claude, category: 'AI Crawler', path: '/stages/s09-rag/', n: 4 },
			{ ua: claude, category: 'AI Crawler', path: '/', n: 2 },
		],
		mdFiles: [{ ua: 'curl/8.7.1', category: '', status: 200, n: 2 }],
	});
	assert.deepEqual(s.stats, { handled: 60, askedForMarkdown: 7, servedMarkdown: 6, mdFilesFetched: 2, languageRedirects: 3 });
	assert.deepEqual(s.byServed, [['page', 51], ['markdown', 6], ['redirect', 3]]);
	assert.deepEqual(s.markdownByAgent, [['AI Crawler › ClaudeBot', 6]]);
	assert.deepEqual(s.markdownPages, [['/stages/s09-rag/', 4], ['/', 2]]);
	assert.deepEqual(s.mdFilesByAgent, [['not verified › curl (200)', 2]]);
});
