// vendored from ooo v0.2.0 — do not edit here
// Outbound HTTP shared by every command. Requests carry a plain, generic User-Agent with no tool name.
import http from 'node:http';
import https from 'node:https';

export const USER_AGENT = 'Mozilla/5.0 (compatible)';

export type RawResponse = { status: number; location: string | undefined };

/** fetch with the generic User-Agent, a timeout and no redirect following unless asked. */
export function get(url: string | URL, init: RequestInit & { timeoutMs?: number } = {}): Promise<Response> {
	const { timeoutMs = 15_000, headers, ...rest } = init;
	return fetch(url, {
		redirect: 'manual',
		signal: AbortSignal.timeout(timeoutMs),
		...rest,
		headers: { 'user-agent': USER_AGENT, ...headers },
	});
}

/**
 * A request with the path sent exactly as given. fetch() and new URL() turn `\` into `/` and resolve `//host`
 * off-site, so open-redirect probes need this.
 */
export function rawGet(base: string, path: string, timeoutMs = 15_000): Promise<RawResponse> {
	const { protocol, hostname, port } = new URL(base);
	return new Promise((resolve, reject) => {
		const request = (protocol === 'https:' ? https : http).request(
			{ hostname, port, path, timeout: timeoutMs, headers: { 'user-agent': USER_AGENT } },
			(res) => {
				res.resume();
				resolve({ status: res.statusCode ?? 0, location: res.headers.location });
			},
		);
		request.on('timeout', () => request.destroy(new Error(`${path}: timed out`)));
		request.on('error', reject);
		request.end();
	});
}

export type SitemapEntry = { loc: string; lastmod: string | undefined };

const unescapeXml = (s: string) =>
	s.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&amp;', '&');

/** The <url> (or <sitemap>) entries of a sitemap or sitemap index. */
export function sitemapEntries(xml: string): SitemapEntry[] {
	return [...xml.matchAll(/<(url|sitemap)>([\s\S]*?)<\/\1>/g)].map(([, , body]) => ({
		loc: unescapeXml(/<loc>\s*([^<]+?)\s*<\/loc>/.exec(body)?.[1] ?? ''),
		lastmod: /<lastmod>\s*([^<]+?)\s*<\/lastmod>/.exec(body)?.[1],
	})).filter((entry) => entry.loc);
}

/**
 * Every page in the sitemaps that robots.txt names (or /sitemap.xml), following sitemap indexes. With `canonical`
 * (the production origin) set, sitemap URLs on it are read from `origin` instead, so a preview deploy reads its own.
 */
export async function livePages(origin: string, canonical?: string): Promise<SitemapEntry[]> {
	return (await liveSitemaps(origin, canonical)).pages;
}

/** livePages, plus the URLs of the sitemap files that were read. */
export async function liveSitemaps(origin: string, canonical?: string): Promise<{ files: string[]; pages: SitemapEntry[] }> {
	const local = (url: string) => (canonical && url.startsWith(`${canonical}/`) ? origin + url.slice(canonical.length) : url);
	const robots = await get(new URL('/robots.txt', origin), { timeoutMs: 30_000 });
	const named = robots.ok ? [...(await robots.text()).matchAll(/^sitemap:\s*(\S+)/gim)].map((m) => local(m[1])) : [];
	const queue = named.length ? named : [new URL('/sitemap.xml', origin).href];
	const pages: SitemapEntry[] = [];
	const seen = new Set<string>();
	while (queue.length) {
		const url = queue.shift()!;
		if (seen.has(url)) continue;
		seen.add(url);
		const res = await get(url, { timeoutMs: 30_000, redirect: 'follow' });
		if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
		const xml = await res.text();
		const entries = sitemapEntries(xml);
		if (/<sitemapindex\b/.test(xml)) queue.push(...entries.map((e) => local(e.loc)));
		else pages.push(...entries);
	}
	return { files: [...seen], pages };
}
