// vendored from ooo v0.6.0 — do not edit here
// ooo smoke <baseUrl>: read the deployed site back the way a crawler sees it, retrying while a fresh deploy settles.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Config } from './config.ts';
import { decode, relLinks, robotsMeta, title } from './html.ts';
import { get, livePages, rawGet } from './http.ts';

export type SmokeOptions = { dist?: string; articles: string[]; tries: number; delaySeconds: number };

const text = (html: string) =>
	decode(html.replace(/<[^>]+>/g, ' '))
		.replace(/\s+/g, ' ')
		.trim();

/** Text of the first real paragraph (40+ characters, so not a callout title) after the content marker. */
export function firstParagraph(html: string, marker?: string): string | undefined {
	const at = [marker, '<main'].map((m) => (m ? html.indexOf(m) : -1)).find((i) => i >= 0) ?? 0;
	return [...html.slice(at).matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) => text(m[1])).find((p) => p.length >= 40);
}

function distPage(dist: string, path: string): string | undefined {
	const file = join(dist, decodeURIComponent(path), path.endsWith('/') ? 'index.html' : '');
	return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
}

const isRedirect = (status: number) => status >= 300 && status < 400;

/** Article paths to check: the ones asked for, plus the newest `count` sitemap pages matching the pattern. */
async function articlePaths(base: string, config: Config, asked: string[]): Promise<string[]> {
	const { latestArticles: count } = config.smoke;
	if (!count || !config.articlePattern) return asked;
	const pattern = config.articlePattern;
	const entries = (await livePages(base, config.origin))
		.map((e, order) => ({ ...e, order, path: new URL(e.loc).pathname }))
		.filter((e) => pattern.test(decodeURIComponent(e.path)));
	entries.sort((a, b) => (b.lastmod ?? '').localeCompare(a.lastmod ?? '') || a.order - b.order);
	return [...new Set([...asked, ...entries.slice(0, count).map((e) => e.path)])];
}

export async function smokeOnce(base: string, config: Config, options: Pick<SmokeOptions, 'dist' | 'articles'>): Promise<string[]> {
	const found: string[] = [];
	const { origin } = new URL(base);
	const smoke = config.smoke;

	let cloudflare = false;
	for (const path of config.keyPages) {
		const res = await get(new URL(path, base));
		const html = await res.text();
		if (res.headers.has('cf-ray')) cloudflare = true;
		if (res.status !== 200) {
			found.push(`${path}: HTTP ${res.status}, expected 200`);
			continue;
		}
		const canonicals = relLinks(html, 'canonical').length;
		if (canonicals !== 1) found.push(`${path}: ${canonicals} canonical links, expected 1`);
		const built = options.dist && distPage(options.dist, path);
		if (built) {
			const paragraph = firstParagraph(built, smoke.contentMarker);
			if (!paragraph) found.push(`${path}: no paragraph of 40+ characters in the build`);
			else if (!text(html).includes(paragraph)) found.push(`${path}: first paragraph missing from the server HTML: ${paragraph.slice(0, 60)}…`);
		}
	}

	const slashless = smoke.slashlessPath ?? config.keyPages.find((p) => p.length > 1 && p.endsWith('/'))?.slice(0, -1);
	if (slashless) {
		const res = await get(new URL(`${slashless}?x=1`, base));
		const location = res.headers.get('location');
		const target = location && new URL(location, base).href;
		if (!smoke.slashRedirectStatus.includes(res.status) || target !== `${origin}${slashless}/?x=1`)
			found.push(`${slashless}?x=1: expected ${smoke.slashRedirectStatus.join(' or ')} to ${origin}${slashless}/?x=1, got ${res.status} ${location ?? ''}`.trim());
	}

	for (const path of ['//evil.example/x', '/\\evil.example/x']) {
		// Expected: a redirect within the site (the leading slashes collapsed) or, unless a redirect is required, a 404.
		// Never a redirect to evil.example.
		const { status, location } = await rawGet(base, path);
		if (isRedirect(status)) {
			if (!location || new URL(location, `${origin}/`).origin !== origin) found.push(`${path}: redirects off the site, to ${location}`);
		} else if (smoke.doubleSlashRedirect || status !== 404)
			found.push(`${path}: HTTP ${status}, expected a redirect within ${origin}${smoke.doubleSlashRedirect ? '' : ' or a 404'}`);
	}

	if (new URL(base).protocol === 'https:') {
		const res = await get(base.replace(/^https:/, 'http:'));
		if (![301, 308].includes(res.status) || !res.headers.get('location')?.startsWith('https://'))
			found.push(`http://: expected a 301 or 308 to https://, got ${res.status} ${res.headers.get('location') ?? ''}`.trim());
	}

	const missing = `/this-page-does-not-exist-${Math.random().toString(36).slice(2, 10)}/`;
	const unknown = await get(new URL(missing, base));
	if (unknown.status !== 404) found.push(`unknown URL ${missing}: HTTP ${unknown.status}, expected 404`);

	// /404/ and /404 must settle within a few hops rather than bounce between each other.
	for (const start of ['/404/', '/404']) {
		let url = new URL(start, base);
		const seen = new Set<string>();
		for (let hop = 0; ; hop++) {
			const res = await get(url);
			if (!isRedirect(res.status)) break;
			if (seen.has(url.href) || hop >= 5) {
				found.push(`${start}: redirect loop (${[...seen].map((u) => new URL(u).pathname).join(' → ')})`);
				break;
			}
			seen.add(url.href);
			url = new URL(res.headers.get('location') ?? '/', url);
		}
	}

	// Behind Cloudflare, /cdn-cgi/ is served by Cloudflare itself and Web Analytics posts its beacon to /cdn-cgi/rum.
	// A redirect rule that catches the path stops Web Analytics without any visible error on the site.
	if (cloudflare) {
		const res = await get(new URL('/cdn-cgi/trace', base));
		if (isRedirect(res.status))
			found.push(`/cdn-cgi/trace: ${res.status} to ${res.headers.get('location') ?? '?'}; a redirect catches /cdn-cgi/, so Cloudflare Web Analytics stops`);
		else if (res.status !== 200) found.push(`/cdn-cgi/trace: HTTP ${res.status}, expected 200`);
	}

	const robots = await get(new URL('/robots.txt', base));
	const robotsText = robots.status === 200 ? await robots.text() : '';
	if (robots.status !== 200) found.push(`/robots.txt: HTTP ${robots.status}`);
	else {
		const sitemaps = [...robotsText.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => m[1]);
		if (!sitemaps.some((s) => s.startsWith(`${config.origin}/`))) found.push(`/robots.txt: no Sitemap line on ${config.origin}`);
		for (const [, value] of robotsText.matchAll(/^\s*disallow:[ \t]*(\S*)/gim))
			if (value && !smoke.robotsAllowedDisallow.includes(value)) found.push(`/robots.txt: unexpected Disallow: ${value}`);
	}

	if (config.indexNowKey) {
		const res = await get(new URL(`/${config.indexNowKey}.txt`, base));
		if (res.status !== 200 || (await res.text()).trim() !== config.indexNowKey)
			found.push(`/${config.indexNowKey}.txt: HTTP ${res.status} or not the IndexNow key`);
	}

	for (const path of await articlePaths(base, config, options.articles)) {
		const res = await get(new URL(path, base));
		const html = await res.text();
		const servedTitle = title(html);
		const built = options.dist ? distPage(options.dist, path) : undefined;
		const builtTitle = built && title(built);
		const noindex = /noindex|none/.test(`${robotsMeta(html)},${res.headers.get('x-robots-tag') ?? ''}`.toLowerCase());
		if (res.status !== 200) found.push(`${path}: HTTP ${res.status}, expected 200`);
		else {
			if (!servedTitle) found.push(`${path}: no <title>`);
			else if (builtTitle && builtTitle !== servedTitle) found.push(`${path}: title "${servedTitle}" is not the built "${builtTitle}"`);
			if (noindex) found.push(`${path}: noindex`);
		}
	}
	return found;
}

export async function runSmoke(base: string, config: Config, options: SmokeOptions): Promise<number> {
	let found: string[] = [];
	for (let attempt = 1; attempt <= options.tries; attempt++) {
		try {
			found = await smokeOnce(base, config, options);
		} catch (error) {
			found = [`request failed: ${(error as Error).message}`];
		}
		if (!found.length || attempt === options.tries) break;
		console.log(`ooo smoke: ${found.length} problem(s) on try ${attempt} of ${options.tries}; retrying in ${options.delaySeconds} s`);
		await new Promise((resolve) => setTimeout(resolve, options.delaySeconds * 1000));
	}
	for (const problem of found) console.log(`error: ${problem}`);
	console.log(`ooo smoke: ${base}: ${found.length ? `${found.length} problem(s)` : 'all passed'}`);
	return found.length ? 1 : 0;
}
