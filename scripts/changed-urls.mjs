// Prints the URLs of pages changed by commits from the last 24 hours, one per line, for IndexNow: `pnpm deploy:ci`
// pipes them into `ooo indexnow --file -` after Workers Builds deploys. Every page in the built sitemap when a shared
// file changed; none when only scripts or docs changed.
// Brave Search, one of the indexes behind Claude's web search, is not an IndexNow participant and has no API: submit
// a new chapter or page by hand at https://search.brave.com/submit-url, and link it from a page that is already
// indexed. Google uses neither; it reads the sitemap.
// Usage: pnpm build && node scripts/changed-urls.mjs
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const host = 'token2agent.com';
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

/** The <loc> values of a sitemap, unescaped. */
export const sitemapLocs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replaceAll('&amp;', '&'));

/** Every page in the built sitemaps (sitemap-0.xml, …), which is what was just deployed. */
function builtSitemapUrls(dist = 'dist') {
	return readdirSync(dist)
		.filter((name) => /^sitemap-\d+\.xml$/.test(name))
		.flatMap((name) => sitemapLocs(readFileSync(`${dist}/${name}`, 'utf8')));
}

function filesChangedToday() {
	const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
	const base = git('rev-list', '-1', '--before=24 hours ago', 'HEAD');
	// No commit older than a day (a fresh or shallow clone): treat everything as changed.
	if (!base) return ['astro.config.mjs'];
	return git('diff', '--name-only', base, 'HEAD').split('\n').filter(Boolean);
}

export function main() {
	const changed = changedUrls(filesChangedToday());
	for (const url of changed === 'all' ? builtSitemapUrls() : changed) console.log(url);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
