import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { modifiedForUrl, pageDates } from '../src/git-dates.ts';

const site = 'https://token2agent.com';

test('a page URL maps to its docs file in every locale, index pages included', () => {
	for (const [path, file] of [
		['/', 'index.mdx'],
		['/en/', 'en/index.mdx'],
		['/stages/s10-tools-mcp/', 'stages/s10-tools-mcp.md'],
		['/en/stages/s10-tools-mcp/', 'en/stages/s10-tools-mcp.md'],
		['/zh-cn/stages/s10-tools-mcp/', 'zh-cn/stages/s10-tools-mcp.md'],
	]) {
		const dates = pageDates(`src/content/docs/${file}`);
		assert.ok(dates, file);
		assert.deepEqual(modifiedForUrl(site + path), dates.modified, path);
	}
});

test('routes without a docs file get no date', () => {
	assert.equal(modifiedForUrl(`${site}/404/`), undefined);
	assert.equal(modifiedForUrl(`${site}/stages/no-such-page/`), undefined);
});

test('commits in .date-ignore-revs do not move the date', () => {
	// b20a26d only removed links from S1 Neural Networks.
	const ignored = Number(execSync('git log -1 --format=%ct b20a26df0c6cca5d82e5bb0ddec3686dddbd36cc', { encoding: 'utf8' }));
	const modified = modifiedForUrl(`${site}/stages/s01-neural-networks/`);
	assert.ok(modified && modified.getTime() < ignored * 1000);
});
