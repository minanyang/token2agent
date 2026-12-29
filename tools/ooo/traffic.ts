// vendored from ooo v0.6.1 — do not edit here
// ooo traffic [days] [--end <time>] [--output file.json] [--html file.html] [--inspect] [--save] [--from-store] [--store <dir>]
// Who reads the site and what else fetches it, from the Cloudflare GraphQL Analytics API. Two sources count different
// things: Web Analytics (the browser beacon, bots excluded) counts people; the zone's HTTP requests count everything
// that reached the edge, split into verified bots (by category and name, with crawl patterns and sitemap coverage),
// scanners and unverified agents. Search Console (gsc.ts) is added when its key is set.
// The token comes from CLOUDFLARE_API_TOKEN (Analytics Read on the zone and on the account); the account comes from the
// zone, or from CLOUDFLARE_ACCOUNT_ID. Free-plan data goes back about 30 days, and adaptive counts can be sampled.
// --save keeps one file per complete UTC day, so history outlives that retention: see the store section below.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { Config, Env } from './config.ts';
import { type Api as GoogleApi, googleClient, gscReport, KEY_ENV, parseOptions as gscOptions, shiftDate } from './gsc.ts';
import { liveSitemaps, USER_AGENT } from './http.ts';
import { renderHtml, sampleLabel } from './traffic-html.ts';

export const TOKEN_ENV = 'CLOUDFLARE_API_TOKEN';
export const ACCOUNT_ENV = 'CLOUDFLARE_ACCOUNT_ID';
// Free-plan adaptive datasets keep about 31 days: a window is at most 30 days and must start within 31 days of now, and
// the previous window is compared only when it starts within them too.
export const RETENTION_DAYS = 30;
const KEPT = 31 * 86_400_000;
const DAY = 86_400_000;

// ---- Classification rules ----

export const AI_CATEGORIES = ['AI Crawler', 'AI Search', 'AI Assistant'];
export const CRAWLER_CATEGORIES = [...AI_CATEGORIES, 'Search Engine Crawler'];
export const crawlerNamePattern =
	/bot\b|bot\/|crawler|spider|claude|anthropic|gptbot|chatgpt|oai-searchbot|perplexity|bytespider|ccbot|meta-external|amazonbot|applebot|cohere|heritrix|externalhit/i;
const toolAgent = /^$|curl|wget|python|aiohttp|go-http|^node|axios|okhttp|java\/|headless|scrapy|libwww|httpclient|^http/i;
export const scanPath =
	/\.env|\.git|\.svn|wp-|\.php|_environment|credentials|appsettings|\.aws|\.ssh|actuator|\.docker|\.DS_Store|\.sqlite|\.sql\b|config\.json/i;
// Tools the site owner runs: Search Console live tests, Cloudflare's Agent Readiness scan, Lighthouse / PageSpeed.
export const selfTriggered = /Google-InspectionTool|Cloudflare-AgentReadiness|Chrome-Lighthouse|Google-PageSpeed|Google-Site-Verification/i;
const aiReferrer = /chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google|copilot\.microsoft|bing\.com\/chat|you\.com|phind|kagi/i;
const searchReferrer = /google\.|bing\.|duckduckgo|yahoo|baidu|yandex|ecosia|brave\.com/i;
const socialReferrers: [string, RegExp][] = [
	['Threads', /threads/i],
	['Instagram', /instagram/i],
	['Facebook', /facebook|fb\./i],
	['other social', /linkedin|twitter|x\.com|t\.co|reddit|bsky|mastodon|ptt|dcard/i],
];

/** Where a page view came from, by its referrer's host. */
export function sourceClass(refererHost: string | null | undefined, host: string): string {
	if (!refererHost) return 'direct / none';
	if (refererHost === host || refererHost.endsWith(`.${host}`)) return 'internal';
	if (aiReferrer.test(refererHost)) return 'AI assistant';
	if (searchReferrer.test(refererHost)) return 'search engine';
	const social = socialReferrers.find(([, pattern]) => pattern.test(refererHost));
	if (social) return social[0];
	if (/github|gitlab/i.test(refererHost)) return 'code hosting';
	return 'other';
}

/** The bot's own name from a user agent, e.g. "ClaudeBot", "GoogleOther" or "meta-webindexer". */
export const crawlerName = (ua: string): string =>
	ua.match(/[\w-]*(?:bot|agent|other|fetcher|spider|inspectiontool|readiness|lighthouse)[\w-]*(?=\/|;|\)|$)/i)?.[0] ??
	ua.match(/compatible; ([\w.-]+)/)?.[1] ??
	ua.match(/^(?!Mozilla)[\w.-]+/)?.[0] ??
	ua.slice(0, 60);

type Browser = 'chrome' | 'firefox' | 'safari';
export type Versions = Record<Browser, number>;

/** Major versions a browser user agent claims; Safari's "Version/" is used for iOS and macOS Safari. */
export const browserVersions = (ua: string): Record<Browser, number | null> => ({
	chrome: Number(ua.match(/(?:Chrome|CriOS)\/(\d+)/)?.[1]) || null,
	firefox: Number(ua.match(/Firefox\/(\d+)/)?.[1]) || null,
	safari: /Chrome|CriOS|Android/.test(ua) ? null : Number(ua.match(/Version\/(\d+)/)?.[1]) || null,
});

/** The newest browser versions seen, used as "current"; browsers update themselves, so real visitors sit near them. */
export function latestVersions(agents: string[]): Versions {
	const latest: Versions = { chrome: 0, firefox: 0, safari: 0 };
	for (const ua of agents) for (const [k, v] of Object.entries(browserVersions(ua)) as [Browser, number | null][]) if (v && v > latest[k]) latest[k] = v;
	return latest;
}

// Chrome and Firefox ship a major version about every four weeks, Safari once a year.
const staleBy: Versions = { chrome: 12, firefox: 12, safari: 2 };
/** A browser version more than about a year behind the newest one seen. */
export const isOutdated = (ua: string, latest: Versions) =>
	(Object.entries(browserVersions(ua)) as [Browser, number | null][]).some(([k, v]) => v && latest[k] && v < latest[k] - staleBy[k]);

/** What a request Cloudflare did not verify as a bot looks like. */
export function agentClass(ua: string, latest: Versions): string {
	if (crawlerNamePattern.test(ua)) return 'crawler name, unverified';
	if (toolAgent.test(ua)) return 'tool or headless';
	return isOutdated(ua, latest) ? 'browser-like, outdated version' : 'browser-like, current version';
}

/** How a verified bot fetched pages: on demand (someone shared a link or asked an assistant) or as a crawl. */
export function crawlPattern(category: string, pages: number, robots: number): 'on demand' | 'crawl' | 'occasional' {
	if (category === 'AI Assistant' || category === 'Page Preview') return 'on demand';
	return robots > 0 || pages >= 10 ? 'crawl' : 'occasional';
}

/** Which queries returned exactly as many rows as their limit, meaning rows were cut off. */
export const truncatedQueries = (results: Record<string, unknown>, limits: Record<string, number>) =>
	Object.entries(limits).filter(([name, limit]) => limit > 1 && ((results[name] as unknown[] | undefined)?.length ?? 0) >= limit).map(([name]) => name);

// ---- Queries ----

/** One window's rows, one aliased GraphQL query each, as the API returns them. */
export type Raw = { from: string; to: string; truncated: string[] } & Record<string, any[]>;
export type CfApi = (path: string, body?: unknown) => Promise<any>;

/** The zone and account queries for one window, and each query's row limit. */
export function buildQueries(ids: { zone: string; account: string }, host: string, from: string, to: string, robotsPaths: string[]) {
	const limits: Record<string, number> = {};
	const s = JSON.stringify;
	const q = (name: string, dataset: string, limit: number, filter: string, fields: string, extra = '') => {
		limits[name] = limit;
		return `${name}: ${dataset}(limit: ${limit}, filter: { ${filter} }${extra}) { ${fields} }`;
	};
	const t = `datetime_geq: ${s(from)}, datetime_lt: ${s(to)}`;
	const verified = `${t}, verifiedBotCategory_neq: ""`;
	const rum = `${t}, requestHost: ${s(host)}, bot: 0`;
	// Whole UTC days that overlap the window.
	const days = `date_geq: ${s(from.slice(0, 10))}, date_lt: ${s(shiftDate(new Date(Date.parse(to) - 1).toISOString().slice(0, 10), 1))}`;
	const zone = `{ viewer { zones(filter: { zoneTag: ${s(ids.zone)} }) {
		${q('daily', 'httpRequests1dGroups', 100, days, 'dimensions { date } sum { requests pageViews cachedRequests } uniq { uniques }', ', orderBy: [date_ASC]')}
		${q('visitors', 'httpRequestsOverviewAdaptiveGroups', 1, t, 'sum { requests pageViews visits }')}
		${q('zoneSample', 'httpRequestsAdaptiveGroups', 1, t, 'count avg { sampleInterval }')}
		${q('status', 'httpRequestsAdaptiveGroups', 100, t, 'count dimensions { edgeResponseStatus }')}
		${q('html', 'httpRequestsAdaptiveGroups', 5000, `${t}, edgeResponseContentTypeName: "html"`, 'count sum { visits } dimensions { verifiedBotCategory userAgent }')}
		${q('bots', 'httpRequestsAdaptiveGroups', 2000, verified, 'count dimensions { verifiedBotCategory userAgent edgeResponseContentTypeName }')}
		${q('botPages', 'httpRequestsAdaptiveGroups', 5000, `${verified}, edgeResponseContentTypeName: "html"`, 'count dimensions { verifiedBotCategory userAgent clientRequestPath }')}
		${q('botHours', 'httpRequestsAdaptiveGroups', 5000, verified, 'count dimensions { verifiedBotCategory userAgent datetimeHour }')}
		${q('botRobots', 'httpRequestsAdaptiveGroups', 500, `${verified}, clientRequestPath_in: ${s(robotsPaths)}`, 'count dimensions { verifiedBotCategory userAgent }')}
		${q('unverified', 'httpRequestsAdaptiveGroups', 5000, `${t}, verifiedBotCategory: ""`, 'count dimensions { userAgent clientRequestPath edgeResponseStatus edgeResponseContentTypeName }', ', orderBy: [count_DESC]')}
	} } }`;
	const account = `{ viewer { accounts(filter: { accountTag: ${s(ids.account)} }) {
		${q('pages', 'rumPageloadEventsAdaptiveGroups', 5000, rum, 'count sum { visits } dimensions { date requestPath refererHost refererPath countryName deviceType }')}
		${q('pagesSample', 'rumPageloadEventsAdaptiveGroups', 1, rum, 'count avg { sampleInterval }')}
		${q('perf', 'rumPerformanceEventsAdaptiveGroups', 1, rum, 'quantiles { firstContentfulPaintP75 pageLoadTimeP50 pageLoadTimeP75 }')}
		${q('vitals', 'rumWebVitalsEventsAdaptiveGroups', 5000, rum, 'sum { lcpGood lcpNeedsImprovement lcpPoor inpGood inpNeedsImprovement inpPoor clsGood clsNeedsImprovement clsPoor } dimensions { requestPath deviceType largestContentfulPaintElement cumulativeLayoutShiftElement }')}
	} } }`;
	return { zone, account, limits };
}

async function graphql(api: CfApi, query: string, need: string) {
	const body = await api('graphql', { query });
	if (body.errors?.length) throw new Error(`Cloudflare GraphQL failed (the token needs ${need}): ${JSON.stringify(body.errors).slice(0, 500)}`);
	return body.data.viewer;
}

async function collect(api: CfApi, ids: { zone: string; account: string }, host: string, from: string, to: string, robotsPaths: string[]): Promise<Raw> {
	const { zone, account, limits } = buildQueries(ids, host, from, to, robotsPaths);
	const [z, a] = await Promise.all([graphql(api, zone, 'Analytics Read on the zone'), graphql(api, account, 'Account Analytics Read')]);
	if (!z.zones[0] || !a.accounts[0]) throw new Error('Cloudflare returned no data for the zone or account; check the token\'s permissions.');
	const raw = { from, to, ...z.zones[0], ...a.accounts[0] } as Raw;
	raw.truncated = truncatedQueries(raw, limits);
	return raw;
}

function cloudflareClient(token: string): CfApi {
	return async (path, body) => {
		const res = await fetch(`https://api.cloudflare.com/client/v4/${path}`, {
			method: body ? 'POST' : 'GET',
			signal: AbortSignal.timeout(90_000),
			headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'user-agent': USER_AGENT },
			body: body ? JSON.stringify(body) : undefined,
		});
		const json = await res.json().catch(() => ({}));
		if (!res.ok && !json.errors?.length) throw new Error(`Cloudflare API failed (HTTP ${res.status}).`);
		return json;
	};
}

/** The zone for the host, or for its parent domain (www.example.com is in the example.com zone). */
async function findZone(api: CfApi, host: string): Promise<{ id: string; account?: { id: string } }> {
	const labels = host.split('.');
	for (let i = 0; i < labels.length - 1; i++) {
		const res = await api(`zones?name=${encodeURIComponent(labels.slice(i).join('.'))}`);
		if (res.errors?.length) throw new Error(`Cloudflare zone lookup failed: ${JSON.stringify(res.errors).slice(0, 300)}`);
		if (res.result?.[0]) return res.result[0];
	}
	throw new Error(`No Cloudflare zone for ${host} is visible to the token in ${TOKEN_ENV}; it needs Analytics Read on the zone.`);
}

// ---- Shaping ----

export type Context = { host: string; audience: string[]; homePaths: string[]; pathGroups: [string, RegExp][] };
export type Sitemap = { paths: string[] } | { error: string };

const count = (r: any): number => r.count;
const visits = (r: any): number => r.sum.visits;
const total = (rows: any[], weight = count) => rows.reduce((n, r) => n + weight(r), 0);
const isHtml = (r: any) => r.dimensions.edgeResponseContentTypeName === 'html';
const isScan = (r: any) => scanPath.test(r.dimensions.clientRequestPath);

/** Rows grouped by `key` (stored under `name`) with each weight summed, sorted by the first weight, largest first. */
function ranked(rows: any[], name: string, key: (r: any) => unknown, weights: Record<string, (r: any) => number>): any[] {
	const out = new Map<unknown, Record<string, number>>();
	for (const r of rows) {
		const k = key(r);
		const sums = out.get(k) ?? (Object.fromEntries(Object.keys(weights).map((w) => [w, 0])) as Record<string, number>);
		for (const [w, weight] of Object.entries(weights)) sums[w] += weight(r);
		out.set(k, sums);
	}
	const first = Object.keys(weights)[0];
	return [...out].map(([k, sums]): Record<string, any> => ({ [name]: k, ...sums })).sort((a, b) => b[first] - a[first]);
}

/** The headline numbers of one window, also used for the previous one. */
export function summary(d: Raw, ctx: Context) {
	const ai = d.bots.filter((r) => AI_CATEGORIES.includes(r.dimensions.verifiedBotCategory));
	const zone = d.visitors[0]?.sum ?? { pageViews: 0, visits: 0 };
	const landings = d.pages.filter((r) => sourceClass(r.dimensions.refererHost, ctx.host) !== 'internal');
	return {
		requests: total(d.status),
		zonePageViews: zone.pageViews as number,
		zoneVisits: zone.visits as number,
		humanViews: total(d.pages),
		humanVisits: total(d.pages, visits),
		landings: total(landings),
		outsideAudience: ctx.audience.length ? total(landings.filter((r) => !ctx.audience.includes(r.dimensions.countryName))) : null,
		verifiedBots: total(d.bots),
		aiBots: total(ai),
		aiHtml: total(ai.filter(isHtml)),
		scans: total(d.unverified.filter(isScan)),
		status4xx: total(d.status.filter((r) => r.dimensions.edgeResponseStatus >= 400 && r.dimensions.edgeResponseStatus < 500)),
		aiReferrals: total(d.pages.filter((r) => sourceClass(r.dimensions.refererHost, ctx.host) === 'AI assistant'), visits),
	};
}

/** Average sample interval of the zone requests and of Web Analytics page loads: 1 is every event, 10 one in ten. */
export function sampling(d: Raw) {
	const interval = (rows: any[]) => (rows[0]?.avg?.sampleInterval == null ? null : Math.round(rows[0].avg.sampleInterval * 100) / 100);
	return { zone: interval(d.zoneSample), webAnalytics: interval(d.pagesSample) };
}

/** Web Analytics occasionally returns no page loads for a window it has Web Vitals for: those are missing, not zero. */
export const missingPageLoads = (d: Raw) => (d.missingDays ? d.missingDays.length > 0 : d.pages.length === 0 && d.vitals.length > 0);

/** One row per verified bot: requests, HTML fetches, distinct pages, robots.txt / sitemap reads and active hours. */
export function botTable(d: Raw) {
	const bots = new Map<string, { category: string; name: string; requests: number; html: number; paths: Set<string>; robots: number; hours: Set<string>; self: boolean }>();
	const bot = (r: any) => {
		const category: string = r.dimensions.verifiedBotCategory;
		const name = crawlerName(r.dimensions.userAgent);
		const key = `${category}\n${name}`;
		if (!bots.has(key)) bots.set(key, { category, name, requests: 0, html: 0, paths: new Set(), robots: 0, hours: new Set(), self: false });
		const b = bots.get(key)!;
		b.self ||= selfTriggered.test(r.dimensions.userAgent);
		return b;
	};
	for (const r of d.bots) {
		const b = bot(r);
		b.requests += r.count;
		if (isHtml(r)) b.html += r.count;
	}
	for (const r of d.botPages) bot(r).paths.add(r.dimensions.clientRequestPath);
	for (const r of d.botRobots) bot(r).robots += r.count;
	for (const r of d.botHours) bot(r).hours.add(r.dimensions.datetimeHour);
	return [...bots.values()]
		.map(({ paths, hours, ...b }) => ({ ...b, pages: paths.size, hours: hours.size, pattern: crawlPattern(b.category, paths.size, b.robots) }))
		.sort((a, b) => b.requests - a.requests);
}

/** How many sitemap pages each AI and search crawler read (in total and per path group), and which no AI bot read. */
export function coverage(d: Raw, bots: ReturnType<typeof botTable>, sitemap: Sitemap, groups: [string, RegExp][]) {
	if ('error' in sitemap) return { error: sitemap.error };
	const listed = new Set(sitemap.paths);
	const fetched = new Map<string, Set<string>>();
	for (const r of d.botPages) {
		const path = r.dimensions.clientRequestPath;
		if (!listed.has(path)) continue;
		const key = `${r.dimensions.verifiedBotCategory}\n${crawlerName(r.dimensions.userAgent)}`;
		fetched.set(key, (fetched.get(key) ?? new Set()).add(path));
	}
	const anyAi = new Set([...fetched].filter(([key]) => AI_CATEGORIES.includes(key.split('\n')[0])).flatMap(([, paths]) => [...paths]));
	const count = (paths: Iterable<string>, re: RegExp) => [...paths].filter((p) => re.test(p)).length;
	return {
		total: sitemap.paths.length,
		groups: groups.map(([name, re]) => ({ name, total: count(sitemap.paths, re) })),
		bots: bots.filter((b) => CRAWLER_CATEGORIES.includes(b.category) && b.pages).map((b) => {
			const paths = fetched.get(`${b.category}\n${b.name}`) ?? new Set<string>();
			return { category: b.category, name: b.name, fetched: paths.size, groups: groups.map(([name, re]) => ({ name, fetched: count(paths, re) })) };
		}),
		unreadByAi: sitemap.paths.filter((p) => !anyAi.has(p)),
	};
}

/** What all requests are: each verified category, scanners, and unverified requests by agent class. */
export function mix(d: Raw, klass: (r: any) => string) {
	const all = [
		...d.bots.map((r) => ({ kind: r.dimensions.verifiedBotCategory, r })),
		...d.unverified.map((r) => ({ kind: isScan(r) ? 'scanner' : `not verified: ${klass(r)}`, r })),
	];
	return ranked(all, 'kind', (x) => x.kind, { requests: (x) => x.r.count, html: (x) => (isHtml(x.r) ? x.r.count : 0) })
		.filter((m) => m.requests || m.html);
}

/** People from Web Analytics: per day, pages, sources, landings, countries, devices and the home page's click-through. */
export function humans(pages: any[], ctx: Context) {
	const dim = (r: any) => r.dimensions;
	const source = (r: any) => sourceClass(dim(r).refererHost, ctx.host);
	const home = (path: string | null | undefined) => ctx.homePaths.includes(path ?? '');
	const both = { views: count, visits };
	const external = pages.filter((r) => source(r) !== 'internal');
	const onward = pages.filter((r) => !home(dim(r).requestPath) && source(r) === 'internal' && home(dim(r).refererPath));
	return {
		daily: ranked(pages, 'date', (r) => dim(r).date, both).sort((a, b) => a.date.localeCompare(b.date)),
		pages: ranked(pages, 'path', (r) => dim(r).requestPath, both),
		sources: ranked(external, 'source', source, { visits, views: count }),
		referrers: ranked(external, 'host', (r) => dim(r).refererHost || '(none)', { visits, views: count }),
		landings: ranked(external, 'key', (r) => [source(r), dim(r).countryName, dim(r).deviceType].join('\n'), both).map(({ key, ...n }) => {
			const [source, country, device] = key.split('\n');
			return { source, country, device, ...n, outsideAudience: ctx.audience.length ? !ctx.audience.includes(country) : null };
		}),
		countries: ranked(pages, 'country', (r) => dim(r).countryName, { visits, views: count }),
		devices: ranked(pages, 'device', (r) => dim(r).deviceType, { visits, views: count }),
		home: {
			paths: ctx.homePaths,
			landings: total(external.filter((r) => home(dim(r).requestPath))),
			onward: total(onward),
			opened: ranked(onward, 'path', (r) => dim(r).requestPath, { views: count }),
		},
	};
}

/** Core Web Vitals as good / needs improvement / poor per metric, and the pages and elements behind poor LCP and CLS. */
export function vitals(rows: any[]) {
	const metric = (m: string) => {
		const sum = (k: string) => rows.reduce((n, r) => n + r.sum[m + k], 0);
		return { good: sum('Good'), needsImprovement: sum('NeedsImprovement'), poor: sum('Poor') };
	};
	const poor = (m: string, element: string) =>
		ranked(rows.filter((r) => r.sum[`${m}Poor`]), 'key', (r) => [r.dimensions.requestPath, r.dimensions.deviceType, r.dimensions[element] ?? ''].join('\n'), {
			count: (r) => r.sum[`${m}Poor`],
		}).map(({ key, count }) => {
			const [path, device, el] = key.split('\n');
			return { path, device, element: el, count };
		});
	return { lcp: metric('lcp'), inp: metric('inp'), cls: metric('cls'), poorLcp: poor('lcp', 'largestContentfulPaintElement'), poorCls: poor('cls', 'cumulativeLayoutShiftElement') };
}

/** Everything about one window and the one before it, from the raw rows, the live sitemap and the site's context. */
export function shape(d: Raw, prev: Raw | null, sitemap: Sitemap, ctx: Context) {
	const latest = latestVersions(d.html.map((r) => r.dimensions.userAgent));
	const klass = (r: any) => agentClass(r.dimensions.userAgent, latest);
	const dim = (r: any) => r.dimensions;
	const unverifiedHtml = d.html.filter((r) => !dim(r).verifiedBotCategory);
	const named = d.unverified.filter((r) => crawlerNamePattern.test(dim(r).userAgent));
	const bad = (r: any) => dim(r).edgeResponseStatus >= 400 || isScan(r);
	const scans = d.unverified.filter(isScan);
	const requestsByAgent = new Map<string, number>();
	for (const r of d.unverified) requestsByAgent.set(dim(r).userAgent, (requestsByAgent.get(dim(r).userAgent) ?? 0) + r.count);
	const browserLike = (kind: string) =>
		ranked(unverifiedHtml.filter((r) => klass(r) === `browser-like, ${kind} version`), 'userAgent', (r) => dim(r).userAgent, { visits })
			.map((row) => ({ ...row, requests: requestsByAgent.get(row.userAgent) ?? 0 }));
	const bots = botTable(d);
	const perf = d.perf[0]?.quantiles;
	return {
		from: d.from,
		to: d.to,
		sampling: sampling(d),
		truncated: d.truncated,
		missingPageLoads: missingPageLoads(d),
		// The stored days that lack page loads, when the window was added up from the store.
		missingPageLoadDays: (d.missingDays ?? []) as string[],
		summary: summary(d, ctx),
		previous: prev && { from: prev.from, to: prev.to, sampling: sampling(prev), truncated: prev.truncated, missingPageLoads: missingPageLoads(prev), summary: summary(prev, ctx) },
		audience: ctx.audience,
		latestBrowsers: latest,
		mix: mix(d, klass),
		zone: {
			daily: d.daily.map((r) => ({ date: dim(r).date, requests: r.sum.requests, pageViews: r.sum.pageViews, uniques: r.uniq.uniques, cachedRequests: r.sum.cachedRequests })),
			status: ranked(d.status, 'status', (r) => dim(r).edgeResponseStatus, { requests: count }),
			visitsBySource: [
				...ranked(d.html.filter((r) => dim(r).verifiedBotCategory), 'kind', (r) => `verified: ${dim(r).verifiedBotCategory}`, { visits }),
				...ranked(unverifiedHtml, 'kind', (r) => `not verified: ${klass(r)}`, { visits }),
			].sort((a, b) => b.visits - a.visits),
			browserLike: { outdated: browserLike('outdated'), current: browserLike('current') },
		},
		bots,
		aiPages: ranked(d.botPages.filter((r) => AI_CATEGORIES.includes(dim(r).verifiedBotCategory)), 'path', (r) => dim(r).clientRequestPath, { requests: count }),
		sitemap: coverage(d, bots, sitemap, ctx.pathGroups),
		unverified: {
			served: ranked(named.filter((r) => !bad(r)), 'name', (r) => crawlerName(dim(r).userAgent), { requests: count }),
			spoofed: ranked(named.filter(bad), 'name', (r) => crawlerName(dim(r).userAgent), { requests: count }),
		},
		scanners: {
			paths: ranked(scans, 'path', (r) => dim(r).clientRequestPath, { requests: count }),
			statuses: ranked(scans, 'status', (r) => dim(r).edgeResponseStatus, { requests: count }),
			agents: ranked(scans, 'userAgent', (r) => dim(r).userAgent, { requests: count }),
		},
		humans: humans(d.pages, ctx),
		// RUM performance quantiles are reported in microseconds.
		performance: perf ? { loadP50Ms: Math.round(perf.pageLoadTimeP50 / 1000), loadP75Ms: Math.round(perf.pageLoadTimeP75 / 1000), fcpP75Ms: Math.round(perf.firstContentfulPaintP75 / 1000) } : null,
		vitals: vitals(d.vitals),
	};
}

export type TrafficReport = ReturnType<typeof shape> & {
	schemaVersion: 1; checkedAt: string; host: string; days: number; retentionDays: number;
	source: { kind: 'live' | 'store'; saved: string[]; missingDays?: string[] }; searchConsole: Record<string, any>;
};

// ---- Daily store ----
// Cloudflare keeps full detail only for about a week: older days come back sampled about 1 in 10, and after about
// 30 days not at all. Saving each complete UTC day while its detail is still there keeps exact history that
// reports can add up later. A day is asked again only while it is recent (see saveDays); its file records the
// sampling it was saved with.

export type StoredDay = { schemaVersion: 1; host: string; date: string; collectedAt: string; raw: Raw };

const dayFile = (dir: string, date: string) => join(dir, `${date}.json`);

/** Where a site keeps its days unless --store says otherwise: .ooo/traffic/daily next to its ooo.config.json. */
export const defaultStore = (config: Config) => join(config.dir, '.ooo', 'traffic', 'daily');

/** The complete UTC days still inside retention, oldest first, ending with yesterday. */
export function retainedDays(now: Date): string[] {
	const today = now.toISOString().slice(0, 10);
	return Array.from({ length: RETENTION_DAYS }, (_, i) => shiftDate(today, i - RETENTION_DAYS));
}

/** The days of a window that ends at the start of `end` (a date), oldest first. */
export const windowDays = (end: string, days: number) => Array.from({ length: days }, (_, i) => shiftDate(end, i - days));

/** Saves every retained day the store lacks, one day per query pair; returns the dates saved. */
const RECHECK_DAYS = 7;
// Web Analytics page loads can arrive more than a day late on a small site (a day saved the next morning with
// 1 visit had 2 two days later, another had none and then 3), so the newest days are always asked again.
const LATE_DAYS = 3;
const coarseness = (d: Raw) => Math.max(...Object.values(sampling(d)).map((n) => n ?? 1));
// About 1 in 1.0x is Cloudflare's normal near-exact answer; 1 in 2 or coarser is worth asking again.
const rough = (d: Raw) => coarseness(d) >= 2 || missingPageLoads(d);
const dayVisits = (d: Raw) => d.pages.reduce((n, r) => n + visits(r), 0);

export async function saveDays(
	collectDay: (from: string, to: string) => Promise<Raw>,
	dir: string,
	host: string,
	now: Date,
): Promise<string[]> {
	mkdirSync(dir, { recursive: true });
	// The store is local data, never source: a .gitignore of its own keeps it out of git wherever it is.
	if (!existsSync(join(dir, '.gitignore'))) writeFileSync(join(dir, '.gitignore'), '*\n');
	const saved: string[] = [];
	const recent = new Set(retainedDays(now).slice(-RECHECK_DAYS));
	const late = new Set(retainedDays(now).slice(-LATE_DAYS));
	for (const date of retainedDays(now)) {
		const file = dayFile(dir, date);
		let old: Raw | null = null;
		if (existsSync(file)) {
			// A day queried soon after it ends can come back sampled; Cloudflare answers exactly for about a week,
			// so a recent day saved coarsely sampled (or without page loads) is asked again. The newest days are
			// asked again anyway for late page loads. The answer is kept if it is no coarser and has no fewer visits.
			old = (JSON.parse(readFileSync(file, 'utf8')) as StoredDay).raw;
			if (!late.has(date) && !(recent.has(date) && rough(old))) continue;
		}
		const raw = await collectDay(`${date}T00:00:00Z`, `${shiftDate(date, 1)}T00:00:00Z`);
		if (old && (coarseness(raw) > coarseness(old) || dayVisits(raw) < dayVisits(old))) continue;
		const day: StoredDay = { schemaVersion: 1, host, date, collectedAt: now.toISOString(), raw };
		// Write then rename, so an interrupted run never leaves a half-written day that would be skipped forever.
		writeFileSync(`${file}.tmp`, JSON.stringify(day) + '\n');
		renameSync(`${file}.tmp`, file);
		saved.push(date);
	}
	return saved;
}

/** The stored days of a window, and the dates it has no file for. */
export function readDays(dir: string, host: string, dates: string[]): { raws: Raw[]; missing: string[] } {
	const raws: Raw[] = [];
	const missing: string[] = [];
	for (const date of dates) {
		const file = dayFile(dir, date);
		if (!existsSync(file)) {
			missing.push(date);
			continue;
		}
		const day = JSON.parse(readFileSync(file, 'utf8')) as StoredDay;
		if (day.host !== host) throw new Error(`${file} holds ${day.host}, not ${host}.`);
		raws.push(day.raw);
	}
	return { raws, missing };
}

/** One window from several days' rows. Grouped rows are concatenated (every table re-groups them), the single-row
 * totals are summed, and the sample interval is averaged weighted by count. Percentiles cannot be added up, so a
 * window of more than one day has no performance quantiles. */
export function mergeDays(days: Raw[], from: string, to: string): Raw {
	const single = new Set(['visitors', 'zoneSample', 'pagesSample', 'perf']);
	const out: Record<string, any> = { from, to, truncated: [], missingDays: days.filter(missingPageLoads).map((d) => d.from.slice(0, 10)) };
	for (const d of days) {
		for (const [key, rows] of Object.entries(d)) if (Array.isArray(rows) && key !== 'truncated' && key !== 'missingDays' && !single.has(key)) (out[key] ??= []).push(...rows);
		out.truncated.push(...d.truncated.map((name) => `${name} (${d.from.slice(0, 10)})`));
	}
	const sum = (rows: any[], f: (r: any) => number) => rows.reduce((n, r) => n + (f(r) ?? 0), 0);
	const visitors = days.flatMap((d) => d.visitors);
	out.visitors = visitors.length
		? [{ sum: { requests: sum(visitors, (r) => r.sum.requests), pageViews: sum(visitors, (r) => r.sum.pageViews), visits: sum(visitors, (r) => r.sum.visits) } }]
		: [];
	const weighted = (rows: any[]) => {
		const known = rows.filter((r) => r.avg?.sampleInterval != null);
		if (!known.length) return [];
		const n = sum(known, (r) => r.count);
		return [{ count: n, avg: { sampleInterval: n ? sum(known, (r) => r.count * r.avg.sampleInterval) / n : Math.max(...known.map((r) => r.avg.sampleInterval)) } }];
	};
	out.zoneSample = weighted(days.flatMap((d) => d.zoneSample));
	out.pagesSample = weighted(days.flatMap((d) => d.pagesSample));
	out.perf = days.length === 1 ? days[0].perf : [];
	return out as Raw;
}

// ---- Command ----

const iso = (ms: number) => new Date(ms).toISOString().replace('.000Z', 'Z');

export function parseOptions(args: string[], now = new Date()) {
	const { values, positionals } = parseArgs({
		args,
		allowPositionals: true,
		options: {
			end: { type: 'string' }, output: { type: 'string' }, html: { type: 'string' }, inspect: { type: 'boolean' }, help: { type: 'boolean' },
			save: { type: 'boolean' }, 'from-store': { type: 'boolean' }, store: { type: 'string' },
		},
	});
	const fromStore = Boolean(values['from-store']);
	const save = Boolean(values.save);
	if (values.store !== undefined && !save && !fromStore) throw new Error('--store <dir> only says where --save and --from-store keep the days.');
	// A stored window is limited only by the history kept; a live one by Cloudflare's retention.
	const maxDays = fromStore ? 3660 : RETENTION_DAYS;
	const days = Number(positionals[0] ?? 7);
	if (positionals.length > 1 || !Number.isInteger(days) || days < 1 || days > maxDays)
		throw new Error(`Choose an integer number of days between 1 and ${maxDays}.`);
	const nowMs = now.getTime();
	const base = { ...values, store: values.store, save, fromStore, days };
	if (fromStore) {
		// Whole UTC days, ending at the start of --end's date (default: today, so the last day is yesterday).
		const today = now.toISOString().slice(0, 10);
		const endDate = values.end === undefined ? today : values.end.slice(0, 10);
		if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate) || !Number.isFinite(Date.parse(endDate)) || endDate > today)
			throw new Error('--end must be a date (YYYY-MM-DD) no later than today.');
		const startDate = shiftDate(endDate, -days);
		return {
			...base, from: `${startDate}T00:00:00Z`, to: `${endDate}T00:00:00Z`,
			previous: { from: `${shiftDate(startDate, -days)}T00:00:00Z`, to: `${startDate}T00:00:00Z` },
		};
	}
	// The default window ends at the start of the current UTC hour, so runs within the same hour agree.
	const end = values.end === undefined ? Math.floor(nowMs / 3_600_000) * 3_600_000 : Date.parse(values.end);
	if (!Number.isFinite(end) || end > nowMs) throw new Error('--end must be an ISO 8601 date-time no later than now.');
	const start = end - days * DAY;
	if (nowMs - start > KEPT) throw new Error('The window would start more than 31 days ago, beyond what Cloudflare keeps.');
	const previous = nowMs - (start - days * DAY) <= KEPT ? { from: iso(start - days * DAY), to: iso(start) } : null;
	return { ...base, from: iso(start), to: iso(end), previous };
}

export const USAGE = 'Usage: ooo traffic [days] [--end <ISO date-time>] [--output file.json] [--html file.html] [--inspect] [--save] [--from-store] [--store <dir>]';

// offline: report from the store without calling Cloudflare at all (no token needed, nothing saved); the viewer uses it.
export type Deps = { cloudflare?: CfApi; google?: GoogleApi; sitemaps?: typeof liveSitemaps; env?: Env; now?: Date; offline?: boolean };

async function searchConsole(config: Config, inspect: boolean, deps: Deps) {
	if (!deps.google && !(deps.env ?? process.env)[KEY_ENV]?.trim()) return { error: `${KEY_ENV} is not set.` };
	try {
		const api = deps.google ?? (await googleClient(deps.env ?? process.env));
		return await gscReport(config, { ...gscOptions([], deps.now), compare: true, targets: config.gsc.targets.length > 0, inspect }, api);
	} catch (error) {
		return { error: `Search Console: ${(error as Error).message}` };
	}
}

export async function buildReport(config: Config, options: ReturnType<typeof parseOptions>, deps: Deps = {}): Promise<TrafficReport> {
	const env = deps.env ?? process.env;
	const host = new URL(config.origin).hostname;
	if (deps.offline && !options.fromStore) throw new Error('An offline report can only be built from the store.');
	// Reading the store without saving needs nothing from Cloudflare, so it needs no token either.
	const offline = deps.offline || (options.fromStore && !options.save);
	let collectWindow = (_from: string, _to: string): Promise<Raw> => Promise.reject(new Error('offline'));
	if (!offline) {
		let api = deps.cloudflare;
		if (!api) {
			const token = env[TOKEN_ENV]?.trim();
			if (!token) throw new Error(`Set ${TOKEN_ENV} to a Cloudflare API token with Analytics Read on the zone and Account Analytics Read.`);
			api = cloudflareClient(token);
		}
		const zone = await findZone(api, host);
		const account = env[ACCOUNT_ENV]?.trim() || zone.account?.id;
		if (!account) throw new Error(`The zone lookup did not name the account; set ${ACCOUNT_ENV}.`);
		const ids = { zone: zone.id, account };
		collectWindow = (from, to) => collect(api, ids, host, from, to, robotsPaths);
	}
	const onOrigin = (url: string) => {
		const u = new URL(url, config.origin);
		return u.origin === config.origin ? [u.pathname] : [];
	};
	let sitemap: Sitemap;
	let robotsPaths = ['/robots.txt', '/sitemap.xml', '/sitemap-index.xml'];
	try {
		const live = await (deps.sitemaps ?? liveSitemaps)(config.origin);
		sitemap = { paths: [...new Set(live.pages.flatMap((p) => onOrigin(p.loc)))] };
		robotsPaths = [...new Set(['/robots.txt', ...live.files.flatMap(onOrigin)])];
	} catch (error) {
		sitemap = { error: `The live sitemap could not be read: ${(error as Error).message}` };
	}
	const now = deps.now ?? new Date();
	const store = options.store ?? defaultStore(config);
	const saved = options.save && !offline ? await saveDays(collectWindow, store, host, now) : [];
	let current: Raw;
	let previous: Raw | null;
	let missing: string[] = [];
	if (options.fromStore) {
		const cur = readDays(store, host, windowDays(options.to.slice(0, 10), options.days));
		if (!cur.raws.length) throw new Error(`No stored days fall in ${options.from} to ${options.to} in ${store}; save some with --save first.`);
		missing = cur.missing;
		current = mergeDays(cur.raws, options.from, options.to);
		// The previous window is compared only when every one of its days is stored.
		const prev = readDays(store, host, windowDays(options.from.slice(0, 10), options.days));
		previous = prev.missing.length ? null : mergeDays(prev.raws, options.previous!.from, options.previous!.to);
	} else {
		[current, previous] = await Promise.all([
			collectWindow(options.from, options.to),
			options.previous ? collectWindow(options.previous.from, options.previous.to) : null,
		]);
	}
	const ctx: Context = { host, ...config.traffic };
	return {
		schemaVersion: 1,
		checkedAt: now.toISOString(),
		host,
		days: options.days,
		retentionDays: RETENTION_DAYS,
		// Where the numbers came from: live from Cloudflare, or added up from stored days (with the days not stored).
		source: options.fromStore ? { kind: 'store' as const, saved, missingDays: missing } : { kind: 'live' as const, saved },
		...shape(current, previous, sitemap, ctx),
		searchConsole: await searchConsole(config, Boolean(options.inspect), deps),
	};
}

function print(r: TrafficReport) {
	const s = r.summary;
	const p = r.previous?.summary;
	const was = (k: keyof typeof s) => (p ? ` (previous ${p[k] ?? '-'})` : '');
	const top = <T>(rows: T[], n = 10) => rows.slice(0, n);
	console.log(`${r.host}: ${r.from} to ${r.to} (${r.days} days, UTC)`);
	if (r.source.saved.length) console.log(`Stored ${r.source.saved.length} new day(s): ${r.source.saved.join(', ')}`);
	if (r.source.kind === 'store') console.log(`Added up from stored days${r.source.missingDays?.length ? `; not stored, so not counted: ${r.source.missingDays.join(', ')}` : ''}`);
	console.log(`Sampling: zone requests ${sampleLabel(r.sampling.zone)}; Web Analytics ${sampleLabel(r.sampling.webAnalytics)}${r.previous ? `; previous window Web Analytics ${sampleLabel(r.previous.sampling.webAnalytics)}` : `; no previous window (${r.source.kind === 'store' ? 'not every day of it is stored' : `it would start beyond the ${r.retentionDays}-day retention`})`}`);
	if (r.truncated.length) console.log(`Incomplete (hit their row limit): ${r.truncated.join(', ')}`);
	if (r.missingPageLoads) console.log(`Web Analytics returned no page loads but did return Web Vitals${r.missingPageLoadDays.length ? ` on ${r.missingPageLoadDays.join(', ')}` : ''}: human numbers are missing, not zero.`);
	console.log(`\nPeople (Web Analytics): ${s.humanViews} page views${was('humanViews')}, ${s.humanVisits} visits${was('humanVisits')}, ${s.landings} landings from outside the site${s.outsideAudience == null ? '' : `, ${s.outsideAudience} from outside ${r.audience.join('/')}`}, ${s.aiReferrals} visits from AI assistants`);
	console.log(`All requests: ${s.requests}${was('requests')}; verified bots ${s.verifiedBots}, AI ${s.aiBots} (${s.aiHtml} HTML pages); scanners ${s.scans}; 4xx ${s.status4xx}`);
	console.log('\nWhat the requests are (requests / HTML)');
	for (const m of r.mix) console.log(`  ${m.requests} / ${m.html}  ${m.kind}`);
	console.log('\nVerified bots (requests / HTML / pages / robots+sitemap / pattern)');
	for (const b of top(r.bots, 15)) console.log(`  ${b.requests} / ${b.html} / ${b.pages} / ${b.robots}  ${b.category} › ${b.name}  ${b.pattern}${b.self ? ' (likely the owner)' : ''}`);
	console.log('\nPages read by AI bots');
	for (const x of top(r.aiPages)) console.log(`  ${x.requests}  ${x.path}`);
	if ('error' in r.sitemap) console.log(`\nSitemap coverage skipped: ${r.sitemap.error}`);
	else console.log(`\nSitemap: ${r.sitemap.total} pages, ${r.sitemap.unreadByAi.length} not read by any verified AI bot`);
	console.log('\nLandings by source, country and device (views)');
	for (const l of top(r.humans.landings)) console.log(`  ${l.views}  ${l.source}  ${l.country}  ${l.device}${l.outsideAudience ? '  (outside audience)' : ''}`);
	console.log('\nPages people read (views)');
	for (const x of top(r.humans.pages)) console.log(`  ${x.views}  ${x.path}`);
	const g = r.searchConsole;
	if (g.error) console.log(`\nSearch Console skipped: ${g.error}`);
	else {
		const t = g.current.totals ?? { clicks: 0, impressions: 0, position: 0 };
		console.log(`\nSearch Console ${g.current.startDate} to ${g.current.endDate}: ${t.clicks} clicks, ${t.impressions} impressions, position ${t.position ? t.position.toFixed(1) : '-'}`);
	}
}

export async function runTraffic(config: Config, args: string[], deps: Deps = {}): Promise<number> {
	const options = parseOptions(args, deps.now);
	if (options.help) {
		console.log(USAGE);
		return 0;
	}
	const report = await buildReport(config, options, deps);
	print(report);
	if (options.output) {
		writeFileSync(options.output, JSON.stringify(report, null, 2) + '\n');
		console.log(`Saved JSON: ${options.output}`);
	}
	if (options.html) {
		writeFileSync(options.html, renderHtml(report));
		console.log(`Saved HTML: ${options.html}`);
	}
	return 0;
}
