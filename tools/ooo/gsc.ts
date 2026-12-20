// vendored from ooo v0.4.0 — do not edit here
// ooo gsc [days] [--targets] [--inspect] [--end YYYY-MM-DD] [--output file.json]
// Read-only Google Search Console report. The service-account key comes from GSC_SERVICE_ACCOUNT_JSON: the key's
// JSON itself, or a path to the key file. Default window: 28 inclusive days ending three days before today in
// Pacific time, finalized data only.
import { createSign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import type { Config, Env } from './config.ts';
import { get, livePages } from './http.ts';

export type Row = { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number };
export type Period = { startDate: string; endDate: string; totals: Row | null; dates: Row[]; pages: Row[]; queryPages: Row[]; queries: Row[]; latestReportedDate: string | null };
export type Api = (url: string, body?: unknown) => Promise<any>;

export const KEY_ENV = 'GSC_SERVICE_ACCOUNT_JSON';

export function shiftDate(date: string, days: number): string {
	return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

export function parseOptions(args: string[], now = new Date()) {
	const { values, positionals } = parseArgs({
		args,
		allowPositionals: true,
		options: { targets: { type: 'boolean' }, inspect: { type: 'boolean' }, end: { type: 'string' }, output: { type: 'string' }, help: { type: 'boolean' } },
	});
	const days = Number(positionals[0] ?? 28);
	if (positionals.length > 1 || !Number.isInteger(days) || days < 1 || days > 365) throw new Error('Choose an integer number of days between 1 and 365.');
	const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
	const endDate = values.end ?? shiftDate(today, -3);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate) || !Number.isFinite(Date.parse(endDate)) || shiftDate(endDate, 0) !== endDate || endDate > today)
		throw new Error('--end must be a valid YYYY-MM-DD date no later than today in Pacific time.');
	return {
		...values,
		days,
		startDate: shiftDate(endDate, 1 - days),
		endDate,
		previousStartDate: shiftDate(endDate, 1 - 2 * days),
		previousEndDate: shiftDate(endDate, -days),
	};
}

// Pagination reduces row-limit loss; Google may still omit anonymized queries and other rows.
export async function fetchRows(api: Api, property: string, body: object, pageSize = 25_000): Promise<Row[]> {
	const rows: Row[] = [];
	for (let startRow = 0; ; startRow += pageSize) {
		const result = await api(`${property}/searchAnalytics/query`, { ...body, type: 'web', dataState: 'final', rowLimit: pageSize, startRow });
		const page: Row[] = result.rows ?? [];
		rows.push(...page);
		if (page.length < pageSize) return rows;
	}
}

/**
 * Daily rows as calendar weeks ending on `end`, oldest first. A day Google did not report counts as zero, so every
 * week spans exactly seven calendar days (slicing the reported rows in sevens would stretch a week over gaps).
 * Position is impression-weighted.
 */
export function weekly(dates: Row[], end: string, weeks: number) {
	const byDay = new Map(dates.map((r) => [r.keys?.[0], r]));
	const out = [];
	for (let w = weeks - 1; w >= 0; w--) {
		const last = shiftDate(end, -7 * w);
		const rows = Array.from({ length: 7 }, (_, i) => byDay.get(shiftDate(last, i - 6))).filter((r): r is Row => Boolean(r));
		const impressions = rows.reduce((sum, r) => sum + r.impressions, 0);
		out.push({
			from: shiftDate(last, -6),
			to: last,
			clicks: rows.reduce((sum, r) => sum + r.clicks, 0),
			impressions,
			position: impressions ? rows.reduce((sum, r) => sum + r.position * r.impressions, 0) / impressions : null,
		});
	}
	return out;
}

// A tracked phrase matches every reported query containing all of its words, so long-tail variants count.
// ASCII words must match whole query words; other words (such as Chinese) match as substrings.
export function matchesKeyword(query: string, keyword: string): boolean {
	const words = (s: string) => s.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
	const queryWords = words(query);
	const joined = queryWords.join(' ');
	return words(keyword).every((w) => (/^[\x20-\x7e]+$/.test(w) ? queryWords.includes(w) : joined.includes(w)));
}

function aggregate(rows: Row[]) {
	if (!rows.length) return null;
	const clicks = rows.reduce((sum, r) => sum + r.clicks, 0);
	const impressions = rows.reduce((sum, r) => sum + r.impressions, 0);
	return {
		clicks,
		impressions,
		ctr: impressions ? clicks / impressions : 0,
		position: rows.reduce((sum, r) => sum + r.position * r.impressions, 0) / impressions,
		queries: rows.map((r) => r.keys![0]),
	};
}

export function targetResults(config: Config, current: Pick<Period, 'pages' | 'queryPages'>, previous: Pick<Period, 'pages' | 'queryPages'>) {
	return config.gsc.targets.map((t) => {
		const page = `${config.origin}${t.page}`;
		const forPage = (period: typeof current) => period.queryPages.filter((row) => row.keys![1] === page);
		const observed = forPage(current);
		const match = (rows: Row[], keyword: string) => aggregate(rows.filter((row) => matchesKeyword(row.keys![0], keyword)));
		return {
			...t,
			page,
			pageMetrics: current.pages.find((row) => row.keys![0] === page) ?? null,
			previousPageMetrics: previous.pages.find((row) => row.keys![0] === page) ?? null,
			observedQueries: observed,
			keywords: t.keywords.map((keyword) => ({ keyword, current: match(observed, keyword), previous: match(forPage(previous), keyword) })),
		};
	});
}

function readKey(env: Env): { client_email: string; private_key: string; token_uri?: string } {
	const raw = env[KEY_ENV]?.trim();
	if (!raw) throw new Error(`Set ${KEY_ENV} to the service account's JSON key, or to the path of the key file.`);
	// Error messages from readFileSync and JSON.parse can quote the input, which here is the key: never pass them on.
	try {
		return JSON.parse(raw.startsWith('{') ? raw : readFileSync(raw, 'utf8'));
	} catch {
		throw new Error(`${KEY_ENV} is neither the key's JSON nor the path of a readable key file.`);
	}
}

/** A Search Console client from the key in `env` (default: this process's environment). */
export async function googleClient(env: Env = process.env): Promise<Api> {
	const key = readKey(env);
	const tokenUrl = key.token_uri ?? 'https://oauth2.googleapis.com/token';
	const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
	const now = Math.floor(Date.now() / 1000);
	const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
		iss: key.client_email,
		scope: 'https://www.googleapis.com/auth/webmasters.readonly',
		aud: tokenUrl,
		iat: now,
		exp: now + 3600,
	})}`;
	const assertion = `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(key.private_key, 'base64url')}`;
	const response = await fetch(tokenUrl, {
		method: 'POST',
		signal: AbortSignal.timeout(45_000),
		body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
	});
	const auth = await response.json();
	if (!response.ok || !auth.access_token) throw new Error(`Google OAuth failed (HTTP ${response.status}).`);
	return async (url, body) => {
		const res = await fetch(url, {
			method: body ? 'POST' : 'GET',
			signal: AbortSignal.timeout(45_000),
			headers: { Authorization: `Bearer ${auth.access_token}`, 'Content-Type': 'application/json' },
			body: body ? JSON.stringify(body) : undefined,
		});
		const json = await res.json();
		if (!res.ok || json.error) throw new Error(`Google API failed (HTTP ${res.status}, ${json.error?.status ?? 'unknown status'}).`);
		return json;
	};
}

async function inspectSitemap(api: Api, config: Config) {
	const urls = (await livePages(config.origin)).map((e) => e.loc);
	if (!urls.length) throw new Error('The live sitemap contained no URLs.');
	const results: Record<string, any>[] = [];
	let cursor = 0;
	await Promise.all(Array.from({ length: 4 }, async () => {
		while (cursor < urls.length) {
			const url = urls[cursor++];
			try {
				const { inspectionResult } = await api('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', { inspectionUrl: url, siteUrl: config.gsc.property });
				const index = inspectionResult.indexStatusResult;
				const result: Record<string, any> = { url, ...index };
				if (index.verdict !== 'PASS') {
					const page = await get(url, { timeoutMs: 30_000, headers: config.locales[0] ? { 'accept-language': config.locales[0] } : {} });
					const html = await page.text();
					const canonical = [...html.matchAll(/<link\b[^>]*>/g)].map((m) => m[0]).find((tag) => /rel=["']canonical["']/.test(tag));
					result.live = {
						status: page.status,
						location: page.headers.get('location'),
						canonical: canonical?.match(/href=["']([^"']+)/)?.[1] ?? null,
						language: html.match(/<html\b[^>]*lang=["']([^"']+)/)?.[1] ?? null,
						noindex: /noindex/i.test(page.headers.get('x-robots-tag') ?? '') ||
							/<meta\b(?=[^>]*name=["'](?:robots|googlebot)["'])(?=[^>]*content=["'][^"']*noindex)[^>]*>/i.test(html),
					};
				}
				results.push(result);
			} catch (e) {
				results.push({ url, error: (e as Error).message });
			}
			if (results.length % 10 === 0) console.log(`  Inspected ${results.length}/${urls.length} URLs`);
		}
	}));
	return results.sort((a, b) => a.url.localeCompare(b.url));
}

function printRows(heading: string, rows: Row[]) {
	console.log(`\n${heading} (clicks / impressions / CTR / average position)`);
	if (!rows.length) console.log('  No reported rows.');
	for (const r of rows) console.log(`  ${r.clicks} / ${r.impressions} / ${(r.ctr * 100).toFixed(2)}% / ${r.position.toFixed(1)}  ${r.keys?.join(' | ') ?? 'property'}`);
}

export const USAGE = 'Usage: ooo gsc [days] [--targets] [--inspect] [--end YYYY-MM-DD] [--output file.json]';

export type GscOptions = ReturnType<typeof parseOptions> & { compare?: boolean };

/**
 * The report as data: the window, its weeks and sitemaps; with `targets` or `compare`, query × page rows and the
 * previous window too; with `inspect`, URL Inspection of every sitemap URL. Prints only inspection progress.
 */
export async function gscReport(config: Config, options: GscOptions, api: Api): Promise<Record<string, any>> {
	const site = config.gsc.property;
	const property = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}`;
	const collect = async (startDate: string, endDate: string, detailed: boolean): Promise<Period> => {
		const dimensions = [[], ['date'], ['page'], ['query'], ...(detailed ? [['query', 'page']] : [])];
		const rows = await Promise.all(dimensions.map((d) => fetchRows(api, property, { startDate, endDate, dimensions: d })));
		return {
			startDate, endDate, totals: rows[0][0] ?? null, dates: rows[1], pages: rows[2],
			queryPages: detailed ? rows[4] : [], queries: rows[3], latestReportedDate: rows[1].at(-1)?.keys?.[0] ?? null,
		};
	};
	const detailed = Boolean(options.targets || options.compare);
	const current = await collect(options.startDate, options.endDate, detailed);
	const previous = detailed ? await collect(options.previousStartDate, options.previousEndDate, true) : null;
	const report: Record<string, any> = {
		schemaVersion: 1, checkedAt: new Date().toISOString(), site, searchType: 'web', dataState: 'final', timeZone: 'America/Los_Angeles',
		current, weeks: weekly(current.dates, current.endDate, Math.floor(options.days / 7)), previous,
		caveats: [
			'Query rows may omit anonymized or truncated data; a missing row is unknown, not rank zero.',
			'Page and property totals use different aggregation. Do not sum page impressions into property impressions.',
			'Average position is not a guarantee of first-page or top-three placement for every search.',
			'A period with no reported rows cannot establish a before/after improvement.',
		],
	};
	report.sitemaps = (await api(`${property}/sitemaps`)).sitemap ?? [];
	if (options.targets && previous) report.targets = targetResults(config, current, previous);
	if (options.inspect) report.inspections = await inspectSitemap(api, config);
	return report;
}

export async function runGsc(config: Config, args: string[], api?: Api): Promise<number> {
	const options = parseOptions(args);
	if (options.help) {
		console.log(USAGE);
		return 0;
	}
	api ??= await googleClient();
	// Print the report before URL Inspection, which is slow and can fail, so a failed inspection keeps the rest.
	const report = await gscReport(config, { ...options, inspect: false }, api);
	const { site, current, previous } = report;
	console.log(`${site}: ${current.startDate} to ${current.endDate} (inclusive, finalized Web data, Pacific time)`);
	console.log(`Latest reported day: ${current.latestReportedDate ?? 'none'}`);
	printRows('Property total', current.totals ? [current.totals] : []);
	if (report.weeks.length) {
		console.log('\nWeekly totals (clicks / impressions / average position; unreported days count as zero)');
		for (const w of report.weeks) console.log(`  ${w.from} to ${w.to}: ${w.clicks} / ${w.impressions} / ${w.position?.toFixed(1) ?? '-'}`);
	}
	console.log('\nSitemaps');
	for (const s of report.sitemaps) console.log(`  ${s.path}: downloaded ${s.lastDownloaded ?? 'never'}, errors ${s.errors}, warnings ${s.warnings}`);
	if (report.targets) {
		console.log(`\nComparison window: ${previous.startDate} to ${previous.endDate}; latest reported day: ${previous.latestReportedDate ?? 'none'}`);
		for (const t of report.targets) {
			console.log(`\n${t.language} / ${t.topic}: ${t.page}`);
			for (const k of t.keywords)
				console.log(`  ${k.keyword}: ${k.current ? `${k.current.queries.length} matching queries, ${k.current.impressions} impressions, ${k.current.clicks} clicks, ${(k.current.ctr * 100).toFixed(2)}% CTR, position ${k.current.position.toFixed(1)}` : 'no reported matching query'}; previous position ${k.previous?.position.toFixed(1) ?? 'unknown'}`);
			printRows('Other observed queries on this page', t.observedQueries
				.filter((r: Row) => !t.keywords.some((k: any) => k.current?.queries.includes(r.keys![0])))
				.sort((a: Row, b: Row) => b.impressions - a.impressions).slice(0, 20));
		}
	} else printRows('Top queries', current.queries.slice(0, 20));
	printRows('Top pages', current.pages.slice(0, 20));
	let exit = 0;
	if (options.inspect) report.inspections = await inspectSitemap(api, config);
	if (report.inspections) {
		const groups = Map.groupBy(report.inspections as Record<string, any>[], (r) => r.coverageState ?? 'Inspection error');
		console.log(`\nIndex status of ${report.inspections.length} sitemap URLs`);
		for (const [state, rows] of groups) {
			console.log(`  ${state}: ${rows.length}`);
			for (const r of rows)
				console.log(`    ${r.url.replace(config.origin, '')}${r.live ? ` HTTP ${r.live.status}, noindex=${r.live.noindex}, canonical=${r.live.canonical}` : ''}${r.error ? ` ERROR: ${r.error}` : ''}`);
		}
		if (report.inspections.some((r: Record<string, any>) => r.error)) exit = 1;
	}
	console.log('\nInterpretation: ' + report.caveats.join(' '));
	if (options.output) {
		writeFileSync(options.output, JSON.stringify(report, null, 2) + '\n');
		console.log(`Saved report: ${options.output}`);
	}
	return exit;
}
