// vendored from ooo v0.5.0 — do not edit here
// ooo indexnow [url ...] [--file list.txt] [--sitemap] [--dry-run] [--strict]
// Tells IndexNow engines which pages changed. The key is public by design: engines check it against /<key>.txt.
// Never fails the caller unless --strict: a failed ping must not fail a deploy.
import { readFileSync } from 'node:fs';
import type { Config } from './config.ts';
import { get, livePages, USER_AGENT } from './http.ts';

export const ENDPOINT = 'https://api.indexnow.org/indexnow';
const BATCH = 10_000; // the protocol's limit per request

export type IndexNowOptions = { urls: string[]; file?: string; sitemap: boolean; dryRun: boolean; endpoint?: string };

/** The URLs to submit: absolute, on the site's host, unique, in the order given. Paths are resolved against the origin. */
export function submittable(urls: string[], origin: string): { urls: string[]; skipped: string[] } {
	const ok: string[] = [];
	const skipped: string[] = [];
	for (const raw of urls) {
		let url: URL;
		try {
			url = new URL(raw, `${origin}/`);
		} catch {
			skipped.push(raw);
			continue;
		}
		if (url.origin === origin) ok.push(url.href);
		else skipped.push(raw);
	}
	return { urls: [...new Set(ok)], skipped };
}

export function payloads(urls: string[], config: Config & { indexNowKey: string }) {
	const host = new URL(config.origin).host;
	const batches = [];
	for (let i = 0; i < urls.length; i += BATCH)
		batches.push({ host, key: config.indexNowKey, keyLocation: `${config.origin}/${config.indexNowKey}.txt`, urlList: urls.slice(i, i + BATCH) });
	return batches;
}

/** Returns true when every batch was accepted (200, or 202 while the key is being verified). */
export async function runIndexNow(config: Config, options: IndexNowOptions): Promise<boolean> {
	const key = config.indexNowKey;
	if (!key) {
		console.log('IndexNow: no indexNowKey in the config; nothing submitted');
		return false;
	}
	let listed = [...options.urls];
	if (options.file) listed.push(...readFileSync(options.file === '-' ? 0 : options.file, 'utf8').split(/\s+/).filter(Boolean));
	if (options.sitemap) listed.push(...(await livePages(config.origin)).map((e) => e.loc));
	const { urls, skipped } = submittable(listed, config.origin);
	for (const url of skipped) console.log(`IndexNow: skipped ${url} (not on ${config.origin})`);
	if (!urls.length) {
		console.log('IndexNow: no URL to submit');
		return true;
	}
	if (options.dryRun) {
		for (const url of urls) console.log(url);
		console.log(`IndexNow: dry run, ${urls.length} URLs not submitted`);
		return true;
	}
	// Engines reject the ping when the key file is not served yet; a later run submits these URLs.
	const keyFile = await get(`${config.origin}/${key}.txt`, { timeoutMs: 30_000 });
	if (keyFile.status !== 200 || (await keyFile.text()).trim() !== key) {
		console.log(`IndexNow: skipped, ${config.origin}/${key}.txt is not served (HTTP ${keyFile.status})`);
		return false;
	}
	let ok = true;
	for (const body of payloads(urls, { ...config, indexNowKey: key })) {
		const res = await fetch(options.endpoint ?? ENDPOINT, {
			method: 'POST',
			headers: { 'content-type': 'application/json; charset=utf-8', 'user-agent': USER_AGENT },
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(30_000),
		});
		console.log(`IndexNow: ${res.status} ${res.statusText} for ${body.urlList.length} URLs`);
		if (res.status !== 200 && res.status !== 202) {
			console.log((await res.text()).slice(0, 500));
			ok = false;
		}
	}
	return ok;
}
