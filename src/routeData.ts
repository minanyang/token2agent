// Adjusts Starlight's hreflang alternates for search engines:
// - x-default points to the English page, so searchers in languages other than Chinese and English get English.
// - hreflang="zh" points to the zh-TW page, so Chinese searchers matched by neither zh-TW nor zh-CN (zh-HK, for
//   example) get Traditional Chinese, not English. zh-CN has its own alternate from the /zh-cn/ locale.
// Makes the 404 page noindex, without a canonical.
// Also replaces the "last updated" date with one that skips the commits in .date-ignore-revs (src/git-dates.ts).
//
// Open Graph (decided 2026-12-18):
// - og:title is the page's SEO <title> without the "｜Token2Agent" suffix, not the short sidebar/H1 label that
//   Starlight puts there: the SEO title says what the page answers, and og:site_name carries the brand.
// - og:site_name is "Token2Agent", the same name as the <title> suffix and the WebSite markup (Head.astro); the
//   localized long titles in astro.config.mjs stay as the header title.
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { pageDates } from './git-dates';

export const onRequest = defineRouteMiddleware((context) => {
	const route = context.locals.starlightRoute;
	// Starlight leaves lastUpdated unset when the build has no full git history (astro.config.mjs).
	const dates = route.entry.filePath && pageDates(route.entry.filePath);
	if (route.lastUpdated && dates) route.lastUpdated = dates.modified;

	const { head } = route;
	const meta = (property: string) => head.find((e) => e.tag === 'meta' && e.attrs?.property === property);
	const title = head.find((e) => e.tag === 'title')?.content;
	const ogTitle = meta('og:title');
	if (title && ogTitle?.attrs) ogTitle.attrs.content = title.replace(/\s*[|｜]\s*Token2Agent\b.*$/, '');
	const siteName = meta('og:site_name');
	if (siteName?.attrs) siteName.attrs.content = 'Token2Agent';

	// The 404 page is the body of every unknown URL: keep it out of the index and give it no canonical.
	if (route.id === '404') {
		const canonical = head.findIndex((e) => e.tag === 'link' && e.attrs?.rel === 'canonical');
		if (canonical !== -1) head.splice(canonical, 1);
		const robots = head.find((e) => e.tag === 'meta' && e.attrs?.name === 'robots');
		if (robots?.attrs) robots.attrs.content = 'noindex';
	}

	const alternate = (hreflang: string) =>
		head.find((e) => e.tag === 'link' && e.attrs?.rel === 'alternate' && e.attrs.hreflang === hreflang);

	const en = alternate('en');
	const zhTW = alternate('zh-TW');
	const xDefault = alternate('x-default');
	if (!en?.attrs || !zhTW?.attrs || !xDefault?.attrs) return;

	xDefault.attrs.href = en.attrs.href;
	head.splice(head.indexOf(zhTW) + 1, 0, { tag: 'link', attrs: { rel: 'alternate', hreflang: 'zh', href: zhTW.attrs.href } });
});
