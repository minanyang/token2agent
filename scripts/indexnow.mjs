// Tells IndexNow engines (Bing, which Copilot uses, plus Yandex, Seznam and others) which pages changed.
// Usage:
//   pnpm indexnow [url ...]   submit these URLs, or every page in the live sitemap when none are given
//   pnpm indexnow --changed   submit pages changed by commits from the last 24 hours (run by `pnpm deploy:ci`
//                             after Workers Builds deploys); all pages when a shared file changed, none when only
//                             scripts or docs changed
// The key is public by design; Bing checks it against public/<key>.txt on the site.
// Brave Search, one of the indexes behind Claude's web search, is not an IndexNow participant and has no API: submit
// a new chapter or page by hand at https://search.brave.com/submit-url, and link it from a page that is already
// indexed. Google uses neither; it reads the sitemap.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { sitemapLocs } from './analytics.mjs';

const host = 'token2agent.com';
const key = '8528213f63e795eb1de0f7fcb171cf98';
const docs = 'src/content/docs/';

// Files that change every page: layout, components, styles, config and the Worker.
const sitewide = /^(src\/(?!content\/docs\/)|public\/|worker\/|astro\.config\.mjs$|package\.json$|pnpm-lock\.yaml$)/;

/**
 * Page URLs for a list of changed repository files, or 'all' when a shared file changed.
 * src/content/docs/zh-cn/stages/s09-rag.md → https://token2agent.com/zh-cn/stages/s09-rag/; index.mdx → /
 */
export function changedUrls(files) {
	if (files.some((file) => sitewide.test(file))) return 'all';
	return [
		...new Set(
			files
				.filter((file) => file.startsWith(docs) && /\.mdx?$/.test(file))
				.map((file) => file.slice(docs.length).replace(/\.mdx?$/, '').replace(/(^|\/)index$/, ''))
				.map((page) => `https://${host}/${page ? `${page}/` : ''}`),
		),
	];
}

const get = async (url) => (await fetch(url, { signal: AbortSignal.timeout(30000) })).text();

async function sitemapUrls() {
	const index = sitemapLocs(await get(`https://${host}/sitemap-index.xml`));
	return (await Promise.all(index.map(async (url) => sitemapLocs(await get(url))))).flat();
}

function filesChangedToday() {
	const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
	const base = git('rev-list', '-1', '--before=24 hours ago', 'HEAD');
	// No commit older than a day (a fresh or shallow clone): treat everything as changed.
	if (!base) return ['astro.config.mjs'];
	return git('diff', '--name-only', base, 'HEAD').split('\n').filter(Boolean);
}

export async function main(args = process.argv.slice(2)) {
	let urls = args.filter((arg) => arg !== '--changed');
	if (args.includes('--changed')) {
		const changed = changedUrls(filesChangedToday());
		urls = changed === 'all' ? await sitemapUrls() : changed;
		if (!urls.length) return console.log('IndexNow: no page changed in the last 24 hours; nothing to submit');
	} else if (!urls.length) urls = await sitemapUrls();

	const res = await fetch('https://api.indexnow.org/indexnow', {
		method: 'POST',
		headers: { 'content-type': 'application/json; charset=utf-8' },
		body: JSON.stringify({ host, key, keyLocation: `https://${host}/${key}.txt`, urlList: urls }),
		signal: AbortSignal.timeout(30000),
	});
	// 200 = accepted, 202 = accepted while the key is still being verified; anything else is an error.
	console.log(`IndexNow: ${res.status} ${res.statusText} for ${urls.length} URLs`);
	if (res.status !== 200 && res.status !== 202) {
		console.error(await res.text());
		process.exitCode = 1;
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
