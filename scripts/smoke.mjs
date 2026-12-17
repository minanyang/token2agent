// Checks the live site after a deploy (run by `pnpm deploy:ci`), with plain requests as a crawler sends them:
// - key pages return 200 with exactly one canonical link and contain their first paragraph from the build (dist/),
//   so the text is in the server HTML rather than added by JavaScript;
// - a page URL without its trailing slash gets a 308 to the slash form, and http:// redirects to https://;
// - `//example.com/x` and `/\example.com/x` redirect within the site, not to example.com;
// - an unknown URL returns 404, and robots.txt names the sitemap.
// Usage: pnpm build && node scripts/smoke.mjs [base URL, default https://token2agent.com]
// Retries for about 30 seconds, since a new deploy can take a moment to reach every location.
import { readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { pathToFileURL } from 'node:url';

const PAGES = ['/', '/stages/s09-rag/', '/en/stages/s09-rag/'];

const text = (html) =>
	html
		.replace(/<[^>]+>/g, ' ')
		.replace(/&nbsp;/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

/** Text of the first real paragraph (40+ characters, so not a callout title) of a built page's main content. */
export function firstParagraph(html) {
	const content = html.slice(html.indexOf('sl-markdown-content'));
	return [...content.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => text(m[1])).find((p) => p.length >= 40);
}

// fetch() and new URL() turn `\` into `/` and resolve `//host` off-site, so this sends the path as it is.
function raw(base, path) {
	const { protocol, hostname, port } = new URL(base);
	return new Promise((resolve, reject) => {
		const request = (protocol === 'https:' ? https : http).request({ hostname, port, path, timeout: 15000 }, (res) => {
			res.resume();
			resolve({ status: res.statusCode, location: res.headers.location });
		});
		request.on('timeout', () => request.destroy(new Error(`${path}: timed out`)));
		request.on('error', reject);
		request.end();
	});
}

async function problems(base) {
	const found = [];
	const get = (path, init) => fetch(new URL(path, base), { redirect: 'manual', signal: AbortSignal.timeout(15000), ...init });
	const { origin } = new URL(base);

	for (const path of PAGES) {
		const res = await get(path);
		const html = await res.text();
		if (res.status !== 200) {
			found.push(`${path}: status ${res.status}`);
			continue;
		}
		const canonicals = html.match(/<link rel="canonical"/g)?.length ?? 0;
		if (canonicals !== 1) found.push(`${path}: ${canonicals} canonical links`);
		const built = firstParagraph(readFileSync(`dist${path}index.html`, 'utf8'));
		if (!built) found.push(`${path}: no paragraph in dist/`);
		else if (!text(html).includes(built)) found.push(`${path}: first paragraph missing from the server HTML: ${built.slice(0, 60)}…`);
	}

	const slashless = await get('/stages/s09-rag?smoke=1');
	if (slashless.status !== 308 || slashless.headers.get('location') !== `${origin}/stages/s09-rag/?smoke=1`)
		found.push(`/stages/s09-rag?smoke=1: expected 308 to the slash form, got ${slashless.status} ${slashless.headers.get('location')}`);

	for (const path of ['//example.com/x', '/\\example.com/x']) {
		const { status, location } = await raw(base, path);
		if (status < 300 || status > 399 || !location?.startsWith(`${origin}/`))
			found.push(`${path}: expected a redirect within ${origin}, got ${status} ${location}`);
	}

	const missing = await get('/no-such-page-smoke-check/');
	if (missing.status !== 404) found.push(`unknown URL: status ${missing.status}, expected 404`);

	const robots = await get('/robots.txt');
	if (robots.status !== 200 || !/^Sitemap: https:\/\//m.test(await robots.text())) found.push('robots.txt: missing or without a Sitemap line');

	if (new URL(base).protocol === 'https:') {
		const http = await fetch(base.replace(/^https:/, 'http:'), { redirect: 'manual', signal: AbortSignal.timeout(15000) });
		if (![301, 308].includes(http.status) || !http.headers.get('location')?.startsWith('https://'))
			found.push(`http://: expected a permanent redirect to https://, got ${http.status}`);
	}
	return found;
}

export async function main(base = process.argv[2] ?? 'https://token2agent.com') {
	let found = [];
	for (let attempt = 1; attempt <= 6; attempt++) {
		try {
			found = await problems(base);
		} catch (error) {
			found = [`request failed: ${error.message}`];
		}
		if (!found.length) break;
		if (attempt < 6) await new Promise((resolve) => setTimeout(resolve, 5000));
	}
	for (const problem of found) console.error(problem);
	console.log(`Smoke check of ${base}: ${found.length ? `${found.length} problem(s)` : 'all passed'}`);
	if (found.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
