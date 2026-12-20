// vendored from ooo v0.3.0 — do not edit here
// The HTML version of `ooo traffic --output`: built from the report JSON alone, so the two always agree.
import type { TrafficReport } from './traffic.ts';

type Cell = string | number | null | undefined;
type Block =
	| { kind: 'warning'; text: string }
	| { kind: 'stats'; items: [string, Cell, string?][] }
	| { kind: 'list'; title: string; rows: [Cell, number][]; of?: number; note?: string; limit?: number; from?: string[] }
	| { kind: 'grid'; title: string; head: string[]; rows: Cell[][]; note?: string; wide?: boolean; from?: string[] };

// User agents, paths and referrers come from the internet, so every value is escaped.
const esc = (s: Cell) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmt = (v: Cell) => (typeof v === 'number' ? v.toLocaleString('en-US') : v);
const pct = (n: number, of: number) => (of ? `${((n / of) * 100).toFixed(1)}%` : '-');

/** An average sample interval in words: 1 means every event was counted. */
export const sampleLabel = (interval: number | null) =>
	interval == null ? 'no data' : interval <= 1 ? 'exact' : `sampled, about 1 in ${interval < 10 ? interval.toFixed(1) : Math.round(interval)}`;

export function renderHtml(r: TrafficReport): string {
	const sections: { title: string; note?: string; blocks: Block[] }[] = [];
	const section = (title: string, note?: string) => sections.push({ title, note, blocks: [] });
	const add = (block: Block) => sections.at(-1)!.blocks.push(block);
	const s = r.summary;
	const p = r.previous?.summary;
	const delta = (k: keyof typeof s) => {
		const [now, before] = [s[k], p?.[k]];
		if (!p || now == null || before == null) return '';
		if (!before) return now ? 'new vs previous period' : 'same as previous period';
		const change = ((now - before) / before) * 100;
		return `${change >= 0 ? '▲' : '▼'} ${Math.abs(change).toFixed(0)}% vs previous (${fmt(before)})`;
	};
	const pathRows = (rows: Record<string, any>[], key: string, value: string): [Cell, number][] => rows.map((x) => [x[key], x[value]]);

	section(
		'Summary',
		`Zone requests: ${sampleLabel(r.sampling.zone)}. Web Analytics: ${sampleLabel(r.sampling.webAnalytics)}; it counts only browsers that ran the beacon, with bots excluded.${
			r.previous
				? ` Changes compare with ${r.previous.from} → ${r.previous.to} (Web Analytics ${sampleLabel(r.previous.sampling.webAnalytics)}).`
				: r.source.kind === 'store'
					? ` No comparison: not every day of the previous ${r.days} days is stored.`
					: ` No comparison: the previous ${r.days} days fall outside the ${r.retentionDays}-day retention.`
		}${r.source.kind === 'store' ? ' Added up from the stored days, one Cloudflare query per day.' : ''}`,
	);
	if (r.source.missingDays?.length)
		add({ kind: 'warning', text: `These days were never stored, so they are not counted: ${r.source.missingDays.join(', ')}.` });
	if (r.truncated.length) add({ kind: 'warning', text: `These queries hit their row limit, so tables built from them are incomplete: ${r.truncated.join(', ')}.` });
	for (const [missing, label] of [[r.missingPageLoads, 'this period'], [r.previous?.missingPageLoads, 'the previous period']] as const)
		if (missing) add({ kind: 'warning', text: `Web Analytics returned no page loads for ${label} but did return Web Vitals, so its human numbers are missing, not zero. Run the report again.` });
	add({
		kind: 'stats',
		items: [
			['Human page views', s.humanViews, delta('humanViews')],
			['Human visits', s.humanVisits, delta('humanVisits')],
			...(s.outsideAudience == null ? [] : [['Landings in the audience', s.landings - s.outsideAudience, `${fmt(s.landings)} landings from outside the site, minus ${fmt(s.outsideAudience)} from outside ${r.audience.join(', ')}`] as [string, Cell, string]]),
			['Visits from AI assistants', s.aiReferrals, 'referrer is ChatGPT, Perplexity, Claude, Gemini…'],
			['Zone requests', s.requests, delta('requests')],
			['Zone page views', s.zonePageViews, `${fmt(s.zoneVisits)} zone visits · ${delta('zonePageViews')}`],
			['Human share of zone visits', pct(s.humanVisits, s.zoneVisits), 'Web Analytics visits ÷ zone visits'],
			['Verified bot requests', s.verifiedBots, `${pct(s.verifiedBots, s.requests)} of all · ${delta('verifiedBots')}`],
			['Verified AI bot requests', s.aiBots, `${pct(s.aiBots, s.requests)} of all · ${delta('aiBots')}`],
			['HTML pages read by AI bots', s.aiHtml, `the rest are JS, CSS and other assets · ${delta('aiHtml')}`],
			['Scanner requests', s.scans, `${pct(s.scans, s.requests)} of all · ${delta('scans')}`],
			['4xx responses', s.status4xx, `${pct(s.status4xx, s.requests)} of all`],
		],
	});

	section('Zone traffic', 'Every request that reached the edge, bots included: the numbers on the dashboard Overview and Analytics › Visitors pages.');
	add({
		kind: 'grid', title: 'What the requests are', head: ['Kind', 'Requests', 'Share', 'HTML'], from: ['bots', 'unverified'],
		rows: r.mix.map((m) => [m.kind, m.requests, pct(m.requests, r.mix.reduce((n, x) => n + x.requests, 0)), m.html]),
		note: 'Verified bots by category, scanners, and the requests Cloudflare did not verify by user agent. People are inside "browser-like, current version"; Web Analytics counts them.',
	});
	add({
		kind: 'grid', title: 'By UTC day', head: ['Date', 'Requests', 'Page views', 'Unique IPs', 'Cached requests'], from: ['daily'],
		rows: r.zone.daily.map((d) => [d.date, d.requests, d.pageViews, d.uniques, d.cachedRequests]),
		note: 'Whole UTC days that overlap the window. Unique IPs are counted per day and cannot be added across days.',
	});
	add({ kind: 'list', title: 'Response status', rows: pathRows(r.zone.status, 'status', 'requests'), of: s.requests, limit: 12, from: ['status'] });

	section('Why zone visits and Web Analytics visits differ', 'A zone visit is an HTML page view whose Referer is missing or from another site, so every bot fetch without a Referer counts as a visit.');
	add({
		kind: 'list', title: 'Zone HTML visits by source', rows: pathRows(r.zone.visitsBySource, 'kind', 'visits'), limit: 20, from: ['html'],
		of: r.zone.visitsBySource.reduce((n, x) => n + x.visits, 0),
		note: `Outdated means more than about a year behind the newest version seen (Chrome ${r.latestBrowsers.chrome}, Firefox ${r.latestBrowsers.firefox}, Safari ${r.latestBrowsers.safari}).`,
	});
	for (const kind of ['outdated', 'current'] as const)
		add({
			kind: 'grid', title: `Browser-like user agents, ${kind} version, with the most zone visits`, head: ['User agent', 'Visits', 'Requests'], from: ['html'],
			rows: r.zone.browserLike[kind].slice(0, 10).map((x) => [x.userAgent, x.visits, x.requests]),
		});

	section('Verified bots and AI crawlers', 'Categories are Cloudflare\'s verified bot categories, the same ones AI Crawl Control uses. AI = AI Crawler, AI Search and AI Assistant.');
	const byCategory = new Map<string, number>();
	for (const b of r.bots) byCategory.set(b.category, (byCategory.get(b.category) ?? 0) + b.requests);
	add({ kind: 'list', title: 'Verified bots by category', rows: [...byCategory].sort((a, b) => b[1] - a[1]), of: s.verifiedBots, limit: 15, from: ['bots'] });
	add({
		kind: 'grid', title: 'Verified bots by name', head: ['Category › bot', 'Requests', 'HTML', 'Pages', 'robots.txt / sitemap', 'Active hours', 'Pattern', 'Note'],
		from: ['bots', 'botPages', 'botRobots', 'botHours'],
		rows: r.bots.map((b) => [`${b.category} › ${b.name}`, b.requests, b.html, b.pages, b.robots, b.hours, b.pattern, b.self ? 'likely you (owner tool)' : '']),
		note: 'Pattern: "on demand" for AI Assistant and Page Preview (a person asked an assistant or shared a link); "crawl" when the bot read robots.txt or a sitemap, or fetched 10+ pages; otherwise "occasional". Requests include JS and CSS fetched to render a page; HTML is the pages themselves.',
	});
	add({ kind: 'list', title: 'Pages read by AI bots', rows: pathRows(r.aiPages, 'path', 'requests'), limit: 30, from: ['botPages'] });
	if ('error' in r.sitemap) add({ kind: 'warning', text: `Sitemap coverage skipped: ${r.sitemap.error}` });
	else {
		const map = r.sitemap;
		add({
			kind: 'grid', title: 'Sitemap coverage by AI and search crawlers', from: ['botPages'],
			head: ['Category › bot', 'Sitemap pages fetched', 'Coverage', ...map.groups.map((g) => g.name)],
			rows: map.bots.map((b) => [`${b.category} › ${b.name}`, `${b.fetched} / ${map.total}`, pct(b.fetched, map.total), ...b.groups.map((g, i) => `${g.fetched} / ${map.groups[i].total}`)]),
			note: `The live sitemap lists ${map.total} pages${map.groups.length ? ` (${map.groups.map((g) => `${g.total} ${g.name}`).join(', ')})` : ''}. Only verified bots count.`,
		});
		add({ kind: 'list', title: 'Sitemap pages no verified AI bot fetched', rows: map.unreadByAi.map((path) => [path, 0]), limit: 40, from: ['botPages'], note: `${map.unreadByAi.length} of ${map.total} sitemap pages.` });
	}
	add({ kind: 'list', title: 'Unverified crawler names that were served', rows: pathRows(r.unverified.served, 'name', 'requests'), limit: 15, from: ['unverified'], note: '2xx/3xx on normal paths: a crawler name that is not on Cloudflare\'s verified list.' });
	add({ kind: 'list', title: 'Unverified crawler names on scanner paths or 4xx', rows: pathRows(r.unverified.spoofed, 'name', 'requests'), limit: 15, from: ['unverified'], note: 'Likely spoofed: a crawler name used by a scanner.' });

	section('Scanners', `${fmt(s.scans)} requests (${pct(s.scans, s.requests)} of all) to paths such as .env, .git and wp-admin.`);
	add({ kind: 'list', title: 'Scanner paths', rows: pathRows(r.scanners.paths, 'path', 'requests'), limit: 15, from: ['unverified'] });
	add({ kind: 'list', title: 'Scanner response codes', rows: pathRows(r.scanners.statuses, 'status', 'requests'), of: s.scans, from: ['unverified'] });
	add({ kind: 'list', title: 'Scanner user agents', rows: pathRows(r.scanners.agents, 'userAgent', 'requests'), limit: 8, from: ['unverified'] });

	section('Human readers', 'Web Analytics, bots excluded.');
	const h = r.humans;
	const homeViews = h.pages.filter((x) => h.home.paths.includes(x.path)).reduce((n, x) => n + x.views, 0);
	add({
		kind: 'stats',
		items: [
			['Page views', s.humanViews, delta('humanViews')],
			['Visits', s.humanVisits, delta('humanVisits')],
			['Page views per visit', s.humanVisits ? (s.humanViews / s.humanVisits).toFixed(2) : '-'],
			['Home page share', pct(homeViews, s.humanViews), `${fmt(homeViews)} of ${fmt(s.humanViews)} page views on ${h.home.paths.join(', ')}`],
			['Home page click-through', pct(h.home.onward, h.home.landings), `${fmt(h.home.onward)} page views reached from ${h.home.paths.join(', ')} per ${fmt(h.home.landings)} landings there from outside the site`],
		],
	});
	add({ kind: 'list', title: 'Pages opened from the home page', rows: pathRows(h.home.opened, 'path', 'views'), of: h.home.onward, from: ['pages'] });
	add({ kind: 'grid', title: 'By UTC day', head: ['Date', 'Page views', 'Visits'], rows: h.daily.map((d) => [d.date, d.views, d.visits]), from: ['pages'], wide: false });
	add({ kind: 'list', title: 'Visits by source type', rows: pathRows(h.sources, 'source', 'visits'), of: s.humanVisits, from: ['pages'] });
	add({
		kind: 'grid', title: 'Landings by source, country and device', head: ['Source', 'Country', 'Device', 'Page views', 'Visits', 'Note'], from: ['pages'],
		rows: h.landings.slice(0, 20).map((l) => [l.source, l.country, l.device, l.views, l.visits, l.outsideAudience ? 'outside the audience' : '']),
		note: r.audience.length ? `Page views from outside the site. Countries outside ${r.audience.join(', ')} are flagged: a source whose views all come from one far country is often the platform's own systems opening the link.` : 'Page views from outside the site.',
	});
	add({ kind: 'list', title: 'Visits by referrer', rows: pathRows(h.referrers, 'host', 'visits'), limit: 15, from: ['pages'] });
	add({ kind: 'list', title: 'Page views by path', rows: pathRows(h.pages, 'path', 'views'), limit: 20, of: s.humanViews, from: ['pages'] });
	add({
		kind: 'grid', title: 'Visits by country', head: ['Country', 'Visits', 'Page views', 'Per visit'], from: ['pages'], wide: false,
		rows: h.countries.map((c) => [c.country, c.visits, c.views, c.visits ? (c.views / c.visits).toFixed(1) : '-']),
	});
	add({ kind: 'list', title: 'Visits by device', rows: pathRows(h.devices, 'device', 'visits'), of: s.humanVisits, from: ['pages'] });

	const g = r.searchConsole;
	section('Google Search Console', g.error ? undefined : `${g.current.startDate} → ${g.current.endDate}, finalized Web data in Pacific time; Search Console lags about three days, so this window ends earlier than the rest of the report.`);
	if (g.error) add({ kind: 'warning', text: `Search Console skipped: ${g.error}` });
	else {
		const t = g.current.totals ?? { clicks: 0, impressions: 0, ctr: 0, position: 0 };
		const pt = g.previous?.totals;
		add({
			kind: 'stats',
			items: [
				['Clicks', t.clicks, pt ? `previous ${fmt(pt.clicks)}` : undefined],
				['Impressions', t.impressions, pt ? `previous ${fmt(pt.impressions)}` : undefined],
				['CTR', `${(t.ctr * 100).toFixed(2)}%`, pt ? `previous ${(pt.ctr * 100).toFixed(2)}%` : undefined],
				['Average position', t.position ? t.position.toFixed(1) : '-', pt?.position ? `previous ${pt.position.toFixed(1)}` : undefined],
			],
		});
		const rows = (list: any[]) => list.slice(0, 20).map((x) => [x.keys.join(' › ').replaceAll(`https://${r.host}`, ''), x.clicks, x.impressions, `${(x.ctr * 100).toFixed(1)}%`, x.position.toFixed(1)]);
		add({
			kind: 'grid', title: 'Weeks', head: ['Week', 'Clicks', 'Impressions', 'Average position'], wide: false,
			rows: g.weeks.map((w: any) => [`${w.from} → ${w.to}`, w.clicks, w.impressions, w.position ? w.position.toFixed(1) : '-']),
			note: 'Position is the impression-weighted average of daily positions. It falls when Google starts showing pages for broader queries at lower ranks, even if no page lost rank.',
		});
		add({ kind: 'grid', title: 'Top queries', head: ['Query', 'Clicks', 'Impressions', 'CTR', 'Position'], rows: rows(g.current.queries), wide: false });
		add({ kind: 'grid', title: 'Top pages', head: ['Page', 'Clicks', 'Impressions', 'CTR', 'Position'], rows: rows(g.current.pages), wide: false });
		add({
			kind: 'grid', title: 'Sitemaps', head: ['Sitemap', 'Last downloaded', 'Errors', 'Warnings'],
			rows: g.sitemaps.map((m: any) => [m.path.replace(`https://${r.host}`, ''), m.lastDownloaded?.slice(0, 10) ?? 'never', Number(m.errors), Number(m.warnings)]),
		});
		if (g.inspections) {
			const states = new Map<string, number>();
			for (const i of g.inspections) states.set(i.coverageState ?? 'Inspection error', (states.get(i.coverageState ?? 'Inspection error') ?? 0) + 1);
			add({ kind: 'list', title: 'Index status of sitemap URLs', rows: [...states].sort((a, b) => b[1] - a[1]), of: g.inspections.length });
		}
	}

	section('Performance', 'Web Analytics, bots excluded.');
	if (r.performance)
		add({
			kind: 'stats',
			items: [['Page load p50', `${fmt(r.performance.loadP50Ms)} ms`], ['Page load p75', `${fmt(r.performance.loadP75Ms)} ms`], ['FCP p75', `${fmt(r.performance.fcpP75Ms)} ms`]],
		});
	add({
		kind: 'grid', title: 'Core Web Vitals', head: ['Metric', 'Good', 'Needs improvement', 'Poor', 'Poor share'], from: ['vitals'],
		rows: (['lcp', 'inp', 'cls'] as const).map((m) => {
			const v = r.vitals[m];
			return [m.toUpperCase(), v.good, v.needsImprovement, v.poor, pct(v.poor, v.good + v.needsImprovement + v.poor)];
		}),
	});
	for (const [key, title] of [['poorLcp', 'Pages with poor LCP'], ['poorCls', 'Pages with poor CLS']] as const)
		add({ kind: 'list', title, rows: r.vitals[key].map((x) => [`${x.path} (${x.device}) ${x.element}`, x.count]), from: ['vitals'] });

	const caption = (b: { title: string; note?: string; from?: string[] }) => {
		const cut = (b.from ?? []).filter((name) => r.truncated.includes(name));
		return `<h3>${esc(b.title)}</h3>${cut.length ? `<p class="warn">Incomplete: ${esc(cut.join(', '))} hit its row limit.</p>` : ''}${b.note ? `<p class="note">${esc(b.note)}</p>` : ''}`;
	};
	const renderBlock = (b: Block) => {
		if (b.kind === 'warning') return `<div class="block wide warning">${esc(b.text)}</div>`;
		if (b.kind === 'stats')
			return `<div class="stats">${b.items
				.map(([label, value, sub]) => `<div class="stat"><div class="label">${esc(label)}</div><div class="value">${esc(fmt(value))}</div>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}</div>`)
				.join('')}</div>`;
		if (b.kind === 'grid')
			return `<div class="block${b.wide === false ? '' : ' wide'}">${caption(b)}<table><thead><tr>${b.head.map((h, i) => `<th${i ? ' class="num"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${
				b.rows.map((row) => `<tr>${row.map((c, i) => `<td${i ? ' class="num"' : ' class="label"'}>${esc(fmt(c))}</td>`).join('')}</tr>`).join('') ||
				'<tr><td class="empty">No data</td></tr>'
			}</tbody></table></div>`;
		const rows = b.rows.slice(0, b.limit ?? 10);
		const more = b.rows.length - rows.length;
		const scale = b.of || Math.max(1, ...rows.map(([, n]) => n));
		const body = rows
			.map(([label, n]) => `<tr><td class="label">${esc(label === '' ? '(none)' : label)}</td><td class="num">${esc(fmt(n))}</td><td class="num muted">${b.of ? pct(n, b.of) : ''}</td><td class="bar"><span style="width:${((n / scale) * 100).toFixed(1)}%"></span></td></tr>`)
			.join('');
		return `<div class="block">${caption(b)}<table>${body || '<tr><td class="empty">No data</td></tr>'}</table>${more > 0 ? `<p class="note">+${more} more</p>` : ''}</div>`;
	};
	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(r.host)} traffic report</title>
<style>
:root { --bg: #f7f7f5; --card: #fff; --text: #1d1d1b; --muted: #6b6b66; --line: #e4e4df; --bar: #3d7bd9; --bar-bg: #e8eef8; --warn-bg: #fdf3dc; --warn: #8a5a00; }
@media (prefers-color-scheme: dark) {
	:root { --bg: #151514; --card: #1f1f1d; --text: #ececea; --muted: #9a9a94; --line: #33332f; --bar: #6aa0f0; --bar-bg: #26303f; --warn-bg: #3a2f17; --warn: #f0c46a; }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { max-width: 1180px; margin: 0 auto; padding: 32px 16px 64px; }
header h1 { margin: 0 0 4px; font-size: 24px; }
header p { margin: 0; color: var(--muted); overflow-wrap: anywhere; }
nav { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 16px 0 8px; }
nav a { color: var(--muted); text-decoration: none; font-size: 13px; }
nav a:hover { color: var(--text); }
section { margin-top: 36px; }
section > h2 { font-size: 18px; margin: 0 0 2px; }
section > .note { margin: 0 0 14px; }
.blocks { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 520px), 1fr)); gap: 16px; }
.block, .stat { background: var(--card); border: 1px solid var(--line); border-radius: 10px; }
.block { padding: 14px 16px; min-width: 0; overflow-x: auto; }
.block.wide { grid-column: 1 / -1; }
.block.warning { background: var(--warn-bg); color: var(--warn); border-color: transparent; }
.block h3 { font-size: 14px; margin: 0 0 2px; }
.note { color: var(--muted); font-size: 12.5px; margin: 0 0 8px; }
.warn { color: var(--warn); font-size: 12.5px; margin: 0 0 6px; }
.stats { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr)); gap: 12px; }
.stat { padding: 12px 14px; }
.stat .label { color: var(--muted); font-size: 12.5px; }
.stat .value { font-size: 24px; font-weight: 600; font-variant-numeric: tabular-nums; }
.stat .sub { color: var(--muted); font-size: 12px; }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; font-weight: 500; color: var(--muted); font-size: 12.5px; border-bottom: 1px solid var(--line); padding: 4px 6px; }
td { padding: 4px 6px; border-bottom: 1px solid var(--line); vertical-align: top; }
tr:last-child td { border-bottom: 0; }
.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.muted, .empty { color: var(--muted); }
td.label { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; word-break: break-all; }
td.bar { width: 28%; min-width: 80px; padding-right: 6px; background: linear-gradient(var(--bar-bg), var(--bar-bg)) no-repeat 6px 10px / calc(100% - 12px) 8px; }
td.bar span { display: block; height: 8px; margin-top: 6px; border-radius: 4px; background: var(--bar); min-width: 2px; }
footer { margin-top: 40px; color: var(--muted); font-size: 12px; }
</style>
</head>
<body>
<main>
<header>
<h1>${esc(r.host)} traffic report</h1>
<p>${esc(r.from)} → ${esc(r.to)} · ${r.days} day${r.days === 1 ? '' : 's'} · checked ${esc(r.checkedAt)}</p>
</header>
<nav>${sections.map((x, i) => `<a href="#s${i + 1}">${i + 1}. ${esc(x.title)}</a>`).join('')}</nav>
${sections
	.map((x, i) => `<section id="s${i + 1}"><h2>${i + 1}. ${esc(x.title)}</h2>${x.note ? `<p class="note">${esc(x.note)}</p>` : ''}<div class="blocks">${x.blocks.map(renderBlock).join('')}</div></section>`)
	.join('\n')}
<footer>From the Cloudflare GraphQL Analytics API and the Search Console API.</footer>
</main>
</body>
</html>
`;
}
