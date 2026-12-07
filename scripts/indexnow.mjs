// Tells IndexNow engines (Bing, which Copilot uses, plus Yandex, Seznam and others) which pages changed.
// Run after a deploy is live: pnpm indexnow [url ...]. With no URLs it submits every page in the live sitemap.
// The key is public by design; Bing checks it against public/<key>.txt on the site.
import { sitemapLocs } from './analytics.mjs';

const host = 'token2agent.com';
const key = '8528213f63e795eb1de0f7fcb171cf98';

const get = async (url) => (await fetch(url, { signal: AbortSignal.timeout(30000) })).text();
const urls = process.argv.slice(2);
if (!urls.length) {
	const index = sitemapLocs(await get(`https://${host}/sitemap-index.xml`));
	urls.push(...(await Promise.all(index.map(async (url) => sitemapLocs(await get(url))))).flat());
}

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
