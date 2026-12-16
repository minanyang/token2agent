// Adjusts Starlight's hreflang alternates for search engines:
// - x-default points to the English page, so searchers in languages other than Chinese and English get English.
// - hreflang="zh" points to the zh-TW page, so Chinese searchers matched by neither zh-TW nor zh-CN (zh-HK, for
//   example) get Traditional Chinese, not English. zh-CN has its own alternate from the /zh-cn/ locale.
// Also replaces the "last updated" date with one that skips the commits in .date-ignore-revs (src/git-dates.ts).
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { pageDates } from './git-dates';

export const onRequest = defineRouteMiddleware((context) => {
	const route = context.locals.starlightRoute;
	// Starlight leaves lastUpdated unset when the build has no full git history (astro.config.mjs).
	const dates = route.entry.filePath && pageDates(route.entry.filePath);
	if (route.lastUpdated && dates) route.lastUpdated = dates.modified;

	const { head } = route;
	const alternate = (hreflang: string) =>
		head.find((e) => e.tag === 'link' && e.attrs?.rel === 'alternate' && e.attrs.hreflang === hreflang);

	const en = alternate('en');
	const zhTW = alternate('zh-TW');
	const xDefault = alternate('x-default');
	if (!en?.attrs || !zhTW?.attrs || !xDefault?.attrs) return;

	xDefault.attrs.href = en.attrs.href;
	head.splice(head.indexOf(zhTW) + 1, 0, { tag: 'link', attrs: { rel: 'alternate', hreflang: 'zh', href: zhTW.attrs.href } });
});
