// vendored from ooo v0.6.0 — do not edit here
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

export type Lang = 'en' | 'zh-TW';
export const LANGS: Lang[] = ['en', 'zh-TW'];

/** An average sample interval in words: 1 means every event was counted. */
export const sampleLabel = (interval: number | null, lang: Lang = 'en') => {
	const zh = lang === 'zh-TW';
	if (interval == null) return zh ? '無資料' : 'no data';
	if (interval <= 1) return zh ? '完整' : 'exact';
	const n = interval < 10 ? interval.toFixed(1) : Math.round(interval);
	return zh ? `抽樣，約 1/${n}` : `sampled, about 1 in ${n}`;
};

// The classifier's labels from traffic.ts, as they appear in table rows. Cloudflare's own bot categories stay in English.
const LABELS_ZH: Record<string, string> = {
	'direct / none': '直接 / 無來源', internal: '站內', 'AI assistant': 'AI 助理', 'search engine': '搜尋引擎', 'other social': '其他社群',
	'code hosting': '程式碼平台', other: '其他', scanner: '掃描器', 'crawler name, unverified': '自稱爬蟲，未驗證', 'tool or headless': '工具或無頭瀏覽器',
	'browser-like, outdated version': '像瀏覽器，舊版本', 'browser-like, current version': '像瀏覽器，現行版本', 'on demand': '即時', crawl: '爬取', occasional: '偶爾',
};

/** "2026-12-13 – 2026-12-19" for whole UTC days (the end is exclusive), otherwise the times to the minute. */
export function period(from: string, to: string): string {
	const midnight = (t: string) => t.endsWith('T00:00:00Z');
	if (midnight(from) && midnight(to)) {
		const last = new Date(Date.parse(to) - 86_400_000).toISOString().slice(0, 10);
		return last === from.slice(0, 10) ? last : `${from.slice(0, 10)} – ${last}`;
	}
	const minute = (t: string) => t.slice(0, 16).replace('T', ' ');
	return `${minute(from)} – ${minute(to)} UTC`;
}

export function renderHtml(r: TrafficReport, lang: Lang = 'en'): string {
	const zh = lang === 'zh-TW';
	const L = (en: string, zhText: string) => (zh ? zhText : en);
	const label = (c: Cell): Cell => {
		if (!zh || typeof c !== 'string') return c;
		if (c.startsWith('not verified: ')) return `未驗證：${LABELS_ZH[c.slice(14)] ?? c.slice(14)}`;
		return LABELS_ZH[c] ?? c;
	};
	const sample = (n: number | null) => sampleLabel(n, lang);
	const sections: { title: string; note?: string; blocks: Block[] }[] = [];
	const section = (title: string, note?: string) => sections.push({ title, note, blocks: [] });
	const add = (block: Block) => sections.at(-1)!.blocks.push(block);
	const s = r.summary;
	const p = r.previous?.summary;
	const delta = (k: keyof typeof s) => {
		const [now, before] = [s[k], p?.[k]];
		if (!p || now == null || before == null) return '';
		if (!before) return now ? L('new vs previous period', '上期為零') : L('same as previous period', '與上期相同');
		const change = ((now - before) / before) * 100;
		return `${change >= 0 ? '▲' : '▼'} ${Math.abs(change).toFixed(0)}% ${L(`vs previous (${fmt(before)})`, `較上期（${fmt(before)}）`)}`;
	};
	const join = (...parts: string[]) => parts.filter(Boolean).join(' · ');
	const ofAll = (n: number) => L(`${pct(n, s.requests)} of all`, `占全部 ${pct(n, s.requests)}`);
	const pathRows = (rows: Record<string, any>[], key: string, value: string): [Cell, number][] => rows.map((x) => [x[key], x[value]]);
	const labelRows = (rows: Record<string, any>[], key: string, value: string): [Cell, number][] => rows.map((x) => [label(x[key]), x[value]]);

	const prevPeriod = r.previous && period(r.previous.from, r.previous.to);
	section(
		L('Summary', '摘要'),
		L(
			`Zone requests: ${sample(r.sampling.zone)}. Web Analytics: ${sample(r.sampling.webAnalytics)}; it counts only browsers that ran the beacon, with bots excluded.${
				r.previous
					? ` Changes compare with ${prevPeriod} (Web Analytics ${sample(r.previous.sampling.webAnalytics)}).`
					: r.source.kind === 'store'
						? ` No comparison: not every day of the previous ${r.days} days is stored.`
						: ` No comparison: the previous ${r.days} days fall outside the ${r.retentionDays}-day retention.`
			}${r.source.kind === 'store' ? ' Added up from the stored days, one Cloudflare query per day.' : ''}`,
			`Zone 請求：${sample(r.sampling.zone)}。Web Analytics：${sample(r.sampling.webAnalytics)}；只計算有執行 beacon 的瀏覽器，不含機器人。${
				r.previous
					? `變化是和 ${prevPeriod} 相比（Web Analytics ${sample(r.previous.sampling.webAnalytics)}）。`
					: r.source.kind === 'store'
						? `沒有比較：前 ${r.days} 天沒有每天都存到。`
						: `沒有比較：前 ${r.days} 天超出 ${r.retentionDays} 天的保留期限。`
			}${r.source.kind === 'store' ? '由每日存檔加總，每天各查一次 Cloudflare。' : ''}`,
		),
	);
	if (r.source.missingDays?.length)
		add({ kind: 'warning', text: L(`These days were never stored, so they are not counted: ${r.source.missingDays.join(', ')}.`, `這些日子沒有存檔，所以沒有算進來：${r.source.missingDays.join('、')}。`) });
	if (r.truncated.length) add({ kind: 'warning', text: L(`These queries hit their row limit, so tables built from them are incomplete: ${r.truncated.join(', ')}.`, `這些查詢達到筆數上限，用它們做的表格不完整：${r.truncated.join(', ')}。`) });
	if (r.missingPageLoads) {
		const days = r.missingPageLoadDays;
		add({
			kind: 'warning',
			text: days.length
				? L(`Web Analytics returned no page loads but did return Web Vitals on ${days.join(', ')}, so the human numbers for those days are missing, not zero. Days older than about a week come from Cloudflare's sampled data, which can leave a day out.`, `Web Analytics 在 ${days.join('、')} 沒有回傳頁面載入，卻有 Web Vitals，所以這些日子的真人數字是缺漏，不是零。超過約一週的日子只有 Cloudflare 的抽樣資料，可能漏掉整天。`)
				: L('Web Analytics returned no page loads for this period but did return Web Vitals, so its human numbers are missing, not zero. Run the report again.', 'Web Analytics 這段期間沒有回傳頁面載入，卻有 Web Vitals，所以真人數字是缺漏，不是零。請重新產生報表。'),
		});
	}
	if (r.previous?.missingPageLoads)
		add({ kind: 'warning', text: L('Web Analytics returned no page loads for the previous period but did return Web Vitals, so its human numbers are missing, not zero.', 'Web Analytics 上一期沒有回傳頁面載入，卻有 Web Vitals，所以上一期的真人數字是缺漏，不是零。') });
	add({
		kind: 'stats',
		items: [
			[L('Human page views', '真人瀏覽頁數'), s.humanViews, delta('humanViews')],
			[L('Human visits', '真人造訪次數'), s.humanVisits, delta('humanVisits')],
			...(s.outsideAudience == null ? [] : [[L('Landings in the audience', '目標讀者的進站數'), s.landings - s.outsideAudience, L(`${fmt(s.landings)} landings from outside the site, minus ${fmt(s.outsideAudience)} from outside ${r.audience.join(', ')}`, `站外進站 ${fmt(s.landings)}，扣掉 ${r.audience.join('、')} 以外的 ${fmt(s.outsideAudience)}`)] as [string, Cell, string]]),
			[L('Visits from AI assistants', '從 AI 助理點進來的造訪'), s.aiReferrals, L('referrer is ChatGPT, Perplexity, Claude, Gemini…', '來源是 ChatGPT、Perplexity、Claude、Gemini…')],
			[L('Zone requests', 'Zone 總請求數'), s.requests, delta('requests')],
			[L('Zone page views', 'Zone 頁面瀏覽'), s.zonePageViews, join(L(`${fmt(s.zoneVisits)} zone visits`, `Zone 造訪 ${fmt(s.zoneVisits)}`), delta('zonePageViews'))],
			[L('Human share of zone visits', 'Zone 造訪中的真人比例'), pct(s.humanVisits, s.zoneVisits), L('Web Analytics visits ÷ zone visits', 'Web Analytics 造訪 ÷ Zone 造訪')],
			[L('Verified bot requests', '已驗證機器人請求'), s.verifiedBots, join(ofAll(s.verifiedBots), delta('verifiedBots'))],
			[L('Verified AI bot requests', '已驗證 AI 機器人請求'), s.aiBots, join(ofAll(s.aiBots), delta('aiBots'))],
			[L('HTML pages read by AI bots', 'AI 機器人讀取的網頁'), s.aiHtml, join(L('the rest are JS, CSS and other assets', '其餘是 JS、CSS 等資源'), delta('aiHtml'))],
			[L('Scanner requests', '掃描器請求'), s.scans, join(ofAll(s.scans), delta('scans'))],
			[L('4xx responses', '4xx 回應'), s.status4xx, ofAll(s.status4xx)],
		],
	});

	section(L('Zone traffic', 'Zone 流量'), L('Every request that reached the edge, bots included: the numbers on the dashboard Overview and Analytics › Visitors pages.', '所有到達 Cloudflare 邊緣的請求，含機器人：也就是 dashboard 的 Overview 和 Analytics › Visitors 頁上的數字。'));
	add({
		kind: 'grid', title: L('What the requests are', '請求的組成'), head: [L('Kind', '類型'), L('Requests', '請求'), L('Share', '比例'), 'HTML'], from: ['bots', 'unverified'],
		rows: r.mix.map((m) => [label(m.kind), m.requests, pct(m.requests, r.mix.reduce((n, x) => n + x.requests, 0)), m.html]),
		note: L('Verified bots by category, scanners, and the requests Cloudflare did not verify by user agent. People are inside "browser-like, current version"; Web Analytics counts them.', '已驗證機器人（依類別）、掃描器，以及 Cloudflare 沒驗證的請求（依 user agent 分類）。真人在「像瀏覽器，現行版本」裡面，由 Web Analytics 計算。'),
	});
	add({
		kind: 'grid', title: L('By UTC day', '每日（UTC）'), head: [L('Date', '日期'), L('Requests', '請求'), L('Page views', '頁面瀏覽'), L('Unique IPs', '不重複 IP'), L('Cached requests', '快取請求')], from: ['daily'],
		rows: r.zone.daily.map((d) => [d.date, d.requests, d.pageViews, d.uniques, d.cachedRequests]),
		note: L('Whole UTC days that overlap the window. Unique IPs are counted per day and cannot be added across days.', '與期間重疊的完整 UTC 日。不重複 IP 是逐日計算，不能跨日相加。'),
	});
	add({ kind: 'list', title: L('Response status', '回應狀態碼'), rows: pathRows(r.zone.status, 'status', 'requests'), of: s.requests, limit: 12, from: ['status'] });

	section(L('Why zone visits and Web Analytics visits differ', '為什麼 Zone 造訪和 Web Analytics 造訪不一樣'), L('A zone visit is an HTML page view whose Referer is missing or from another site, so every bot fetch without a Referer counts as a visit.', 'Zone 造訪是 Referer 為空或來自其他網站的 HTML 頁面瀏覽，所以每個不帶 Referer 的機器人請求都會被算成一次造訪。'));
	add({
		kind: 'list', title: L('Zone HTML visits by source', 'Zone HTML 造訪來源'), rows: labelRows(r.zone.visitsBySource, 'kind', 'visits'), limit: 20, from: ['html'],
		of: r.zone.visitsBySource.reduce((n, x) => n + x.visits, 0),
		note: L(`Outdated means more than about a year behind the newest version seen (Chrome ${r.latestBrowsers.chrome}, Firefox ${r.latestBrowsers.firefox}, Safari ${r.latestBrowsers.safari}).`, `舊版本指比看到的最新版本（Chrome ${r.latestBrowsers.chrome}、Firefox ${r.latestBrowsers.firefox}、Safari ${r.latestBrowsers.safari}）落後約一年以上。`),
	});
	for (const kind of ['outdated', 'current'] as const)
		add({
			kind: 'grid', title: L(`Browser-like user agents, ${kind} version, with the most zone visits`, `Zone 造訪最多的像瀏覽器 user agent（${kind === 'outdated' ? '舊版本' : '現行版本'}）`), head: ['User agent', L('Visits', '造訪'), L('Requests', '請求')], from: ['html'],
			rows: r.zone.browserLike[kind].slice(0, 10).map((x) => [x.userAgent, x.visits, x.requests]),
		});

	section(L('Verified bots and AI crawlers', '已驗證機器人與 AI 爬蟲'), L('Categories are Cloudflare\'s verified bot categories, the same ones AI Crawl Control uses. AI = AI Crawler, AI Search and AI Assistant.', '類別是 Cloudflare 的已驗證機器人類別，與 AI Crawl Control 相同。AI = AI Crawler、AI Search 和 AI Assistant。'));
	const byCategory = new Map<string, number>();
	for (const b of r.bots) byCategory.set(b.category, (byCategory.get(b.category) ?? 0) + b.requests);
	add({ kind: 'list', title: L('Verified bots by category', '已驗證機器人（依類別）'), rows: [...byCategory].sort((a, b) => b[1] - a[1]), of: s.verifiedBots, limit: 15, from: ['bots'] });
	add({
		kind: 'grid', title: L('Verified bots by name', '已驗證機器人（依名稱）'), head: [L('Category › bot', '類別 › 機器人'), L('Requests', '請求'), 'HTML', L('Pages', '頁數'), 'robots.txt / sitemap', L('Active hours', '活躍時數'), L('Pattern', '模式'), L('Note', '備註')],
		from: ['bots', 'botPages', 'botRobots', 'botHours'],
		rows: r.bots.map((b) => [`${b.category} › ${b.name}`, b.requests, b.html, b.pages, b.robots, b.hours, label(b.pattern), b.self ? L('likely you (owner tool)', '可能是你自己（站長工具）') : '']),
		note: L('Pattern: "on demand" for AI Assistant and Page Preview (a person asked an assistant or shared a link); "crawl" when the bot read robots.txt or a sitemap, or fetched 10+ pages; otherwise "occasional". Requests include JS and CSS fetched to render a page; HTML is the pages themselves.', '模式：AI Assistant 和 Page Preview 是「即時」（有人問了 AI 助理或分享了連結）；讀過 robots.txt 或 sitemap、或抓了 10 頁以上是「爬取」；其他是「偶爾」。請求包含為了渲染頁面而抓的 JS 和 CSS；HTML 才是網頁本身。'),
	});
	add({ kind: 'list', title: L('Pages read by AI bots', 'AI 機器人讀取的頁面'), rows: pathRows(r.aiPages, 'path', 'requests'), limit: 30, from: ['botPages'] });
	if ('error' in r.sitemap) add({ kind: 'warning', text: L(`Sitemap coverage skipped: ${r.sitemap.error}`, `略過 sitemap 覆蓋率：${r.sitemap.error}`) });
	else {
		const map = r.sitemap;
		add({
			kind: 'grid', title: L('Sitemap coverage by AI and search crawlers', 'AI 與搜尋爬蟲的 sitemap 覆蓋率'), from: ['botPages'],
			head: [L('Category › bot', '類別 › 機器人'), L('Sitemap pages fetched', '抓過的 sitemap 頁面'), L('Coverage', '覆蓋率'), ...map.groups.map((g) => g.name)],
			rows: map.bots.map((b) => [`${b.category} › ${b.name}`, `${b.fetched} / ${map.total}`, pct(b.fetched, map.total), ...b.groups.map((g, i) => `${g.fetched} / ${map.groups[i].total}`)]),
			note: L(`The live sitemap lists ${map.total} pages${map.groups.length ? ` (${map.groups.map((g) => `${g.total} ${g.name}`).join(', ')})` : ''}. Only verified bots count.`, `線上 sitemap 列了 ${map.total} 頁${map.groups.length ? `（${map.groups.map((g) => `${g.name} ${g.total}`).join('、')}）` : ''}。只計算已驗證機器人。`),
		});
		add({ kind: 'list', title: L('Sitemap pages no verified AI bot fetched', '沒有任何已驗證 AI 機器人抓過的 sitemap 頁面'), rows: map.unreadByAi.map((path) => [path, 0]), limit: 40, from: ['botPages'], note: L(`${map.unreadByAi.length} of ${map.total} sitemap pages.`, `sitemap ${map.total} 頁中的 ${map.unreadByAi.length} 頁。`) });
	}
	add({ kind: 'list', title: L('Unverified crawler names that were served', '有被正常回應的未驗證爬蟲'), rows: pathRows(r.unverified.served, 'name', 'requests'), limit: 15, from: ['unverified'], note: L('2xx/3xx on normal paths: a crawler name that is not on Cloudflare\'s verified list.', '一般路徑上的 2xx/3xx：不在 Cloudflare 已驗證清單上的爬蟲名稱。') });
	add({ kind: 'list', title: L('Unverified crawler names on scanner paths or 4xx', '出現在掃描路徑或 4xx 的未驗證爬蟲'), rows: pathRows(r.unverified.spoofed, 'name', 'requests'), limit: 15, from: ['unverified'], note: L('Likely spoofed: a crawler name used by a scanner.', '很可能是冒名：掃描器借用了爬蟲名稱。') });

	section(L('Scanners', '掃描器'), L(`${fmt(s.scans)} requests (${pct(s.scans, s.requests)} of all) to paths such as .env, .git and wp-admin.`, `${fmt(s.scans)} 個請求（占全部 ${pct(s.scans, s.requests)}）打向 .env、.git、wp-admin 這類路徑。`));
	add({ kind: 'list', title: L('Scanner paths', '掃描路徑'), rows: pathRows(r.scanners.paths, 'path', 'requests'), limit: 15, from: ['unverified'] });
	add({ kind: 'list', title: L('Scanner response codes', '掃描的回應狀態碼'), rows: pathRows(r.scanners.statuses, 'status', 'requests'), of: s.scans, from: ['unverified'] });
	add({ kind: 'list', title: L('Scanner user agents', '掃描器的 user agent'), rows: pathRows(r.scanners.agents, 'userAgent', 'requests'), limit: 8, from: ['unverified'] });

	section(L('Human readers', '真人讀者'), L('Web Analytics, bots excluded.', 'Web Analytics，不含機器人。'));
	const h = r.humans;
	const homeViews = h.pages.filter((x) => h.home.paths.includes(x.path)).reduce((n, x) => n + x.views, 0);
	const home = h.home.paths.join(', ');
	add({
		kind: 'stats',
		items: [
			[L('Page views', '瀏覽頁數'), s.humanViews, delta('humanViews')],
			[L('Visits', '造訪次數'), s.humanVisits, delta('humanVisits')],
			[L('Page views per visit', '每次造訪瀏覽頁數'), s.humanVisits ? (s.humanViews / s.humanVisits).toFixed(2) : '-'],
			[L('Home page share', '首頁占比'), pct(homeViews, s.humanViews), L(`${fmt(homeViews)} of ${fmt(s.humanViews)} page views on ${home}`, `${fmt(s.humanViews)} 次瀏覽中有 ${fmt(homeViews)} 次在 ${home}`)],
			[L('Home page click-through', '首頁點進率'), pct(h.home.onward, h.home.landings), L(`${fmt(h.home.onward)} page views reached from ${home} per ${fmt(h.home.landings)} landings there from outside the site`, `從站外進到 ${home} ${fmt(h.home.landings)} 次，再點進其他頁 ${fmt(h.home.onward)} 次`)],
		],
	});
	add({ kind: 'list', title: L('Pages opened from the home page', '從首頁點進的頁面'), rows: pathRows(h.home.opened, 'path', 'views'), of: h.home.onward, from: ['pages'] });
	add({ kind: 'grid', title: L('By UTC day', '每日（UTC）'), head: [L('Date', '日期'), L('Page views', '瀏覽頁數'), L('Visits', '造訪')], rows: h.daily.map((d) => [d.date, d.views, d.visits]), from: ['pages'], wide: false });
	add({ kind: 'list', title: L('Visits by source type', '造訪來源類型'), rows: labelRows(h.sources, 'source', 'visits'), of: s.humanVisits, from: ['pages'] });
	add({
		kind: 'grid', title: L('Landings by source, country and device', '進站：來源、國家、裝置'), head: [L('Source', '來源'), L('Country', '國家'), L('Device', '裝置'), L('Page views', '瀏覽頁數'), L('Visits', '造訪'), L('Note', '備註')], from: ['pages'],
		rows: h.landings.slice(0, 20).map((l) => [label(l.source), l.country, l.device, l.views, l.visits, l.outsideAudience ? L('outside the audience', '目標讀者以外') : '']),
		note: r.audience.length
			? L(`Page views from outside the site. Countries outside ${r.audience.join(', ')} are flagged: a source whose views all come from one far country is often the platform's own systems opening the link.`, `從站外進來的瀏覽。${r.audience.join('、')} 以外的國家會標註：如果某個來源的瀏覽全部來自一個遙遠的國家，常是平台自己的系統在打開連結。`)
			: L('Page views from outside the site.', '從站外進來的瀏覽。'),
	});
	add({ kind: 'list', title: L('Visits by referrer', '造訪來源網站'), rows: pathRows(h.referrers, 'host', 'visits'), limit: 15, from: ['pages'] });
	add({ kind: 'list', title: L('Page views by path', '各頁瀏覽數'), rows: pathRows(h.pages, 'path', 'views'), limit: 20, of: s.humanViews, from: ['pages'] });
	add({
		kind: 'grid', title: L('Visits by country', '各國造訪'), head: [L('Country', '國家'), L('Visits', '造訪'), L('Page views', '瀏覽頁數'), L('Per visit', '每次造訪')], from: ['pages'], wide: false,
		rows: h.countries.map((c) => [c.country, c.visits, c.views, c.visits ? (c.views / c.visits).toFixed(1) : '-']),
	});
	add({ kind: 'list', title: L('Visits by device', '各裝置造訪'), rows: pathRows(h.devices, 'device', 'visits'), of: s.humanVisits, from: ['pages'] });

	const g = r.searchConsole;
	section(
		'Google Search Console',
		g.error ? undefined : L(`${g.current.startDate} – ${g.current.endDate}, finalized Web data in Pacific time; Search Console lags about three days, so this window ends earlier than the rest of the report.`, `${g.current.startDate} – ${g.current.endDate}，太平洋時間的已定案網頁搜尋資料；Search Console 約延遲三天，所以這段期間比報表其他部分早結束。`),
	);
	if (g.error) add({ kind: 'warning', text: L(`Search Console skipped: ${g.error}`, `略過 Search Console：${g.error}`) });
	else {
		const t = g.current.totals ?? { clicks: 0, impressions: 0, ctr: 0, position: 0 };
		const pt = g.previous?.totals;
		const was = (v: string) => L(`previous ${v}`, `上期 ${v}`);
		add({
			kind: 'stats',
			items: [
				[L('Clicks', '點擊'), t.clicks, pt ? was(String(fmt(pt.clicks))) : undefined],
				[L('Impressions', '曝光'), t.impressions, pt ? was(String(fmt(pt.impressions))) : undefined],
				[L('CTR', '點閱率'), `${(t.ctr * 100).toFixed(2)}%`, pt ? was(`${(pt.ctr * 100).toFixed(2)}%`) : undefined],
				[L('Average position', '平均排名'), t.position ? t.position.toFixed(1) : '-', pt?.position ? was(pt.position.toFixed(1)) : undefined],
			],
		});
		const rows = (list: any[]) => list.slice(0, 20).map((x) => [x.keys.join(' › ').replaceAll(`https://${r.host}`, ''), x.clicks, x.impressions, `${(x.ctr * 100).toFixed(1)}%`, x.position.toFixed(1)]);
		const head = (first: string) => [first, L('Clicks', '點擊'), L('Impressions', '曝光'), L('CTR', '點閱率'), L('Position', '排名')];
		add({
			kind: 'grid', title: L('Weeks', '每週'), head: [L('Week', '週'), L('Clicks', '點擊'), L('Impressions', '曝光'), L('Average position', '平均排名')], wide: false,
			rows: g.weeks.map((w: any) => [`${w.from} – ${w.to}`, w.clicks, w.impressions, w.position ? w.position.toFixed(1) : '-']),
			note: L('Position is the impression-weighted average of daily positions. It falls when Google starts showing pages for broader queries at lower ranks, even if no page lost rank.', '排名是每日排名依曝光加權的平均。Google 開始在更廣的查詢、較後的位置顯示頁面時，平均排名會變差，即使沒有任何頁面掉名次。'),
		});
		add({ kind: 'grid', title: L('Top queries', '熱門查詢'), head: head(L('Query', '查詢')), rows: rows(g.current.queries), wide: false });
		add({ kind: 'grid', title: L('Top pages', '熱門頁面'), head: head(L('Page', '頁面')), rows: rows(g.current.pages), wide: false });
		add({
			kind: 'grid', title: 'Sitemaps', head: ['Sitemap', L('Last downloaded', '最後下載'), L('Errors', '錯誤'), L('Warnings', '警告')],
			rows: g.sitemaps.map((m: any) => [m.path.replace(`https://${r.host}`, ''), m.lastDownloaded?.slice(0, 10) ?? L('never', '從未'), Number(m.errors), Number(m.warnings)]),
		});
		if (g.inspections) {
			const states = new Map<string, number>();
			for (const i of g.inspections) states.set(i.coverageState ?? 'Inspection error', (states.get(i.coverageState ?? 'Inspection error') ?? 0) + 1);
			add({ kind: 'list', title: L('Index status of sitemap URLs', 'sitemap 網址的索引狀態'), rows: [...states].sort((a, b) => b[1] - a[1]), of: g.inspections.length });
		}
	}

	section(L('Performance', '效能'), L('Web Analytics, bots excluded.', 'Web Analytics，不含機器人。'));
	if (r.performance)
		add({
			kind: 'stats',
			items: [[L('Page load p50', '頁面載入 p50'), `${fmt(r.performance.loadP50Ms)} ms`], [L('Page load p75', '頁面載入 p75'), `${fmt(r.performance.loadP75Ms)} ms`], ['FCP p75', `${fmt(r.performance.fcpP75Ms)} ms`]],
		});
	add({
		kind: 'grid', title: 'Core Web Vitals', head: [L('Metric', '指標'), L('Good', '良好'), L('Needs improvement', '待改善'), L('Poor', '不佳'), L('Poor share', '不佳比例')], from: ['vitals'],
		rows: (['lcp', 'inp', 'cls'] as const).map((m) => {
			const v = r.vitals[m];
			return [m.toUpperCase(), v.good, v.needsImprovement, v.poor, pct(v.poor, v.good + v.needsImprovement + v.poor)];
		}),
	});
	for (const [key, title] of [['poorLcp', L('Pages with poor LCP', 'LCP 不佳的頁面')], ['poorCls', L('Pages with poor CLS', 'CLS 不佳的頁面')]] as const)
		add({ kind: 'list', title, rows: r.vitals[key].map((x) => [`${x.path} (${x.device}) ${x.element}`, x.count]), from: ['vitals'] });

	const noData = L('No data', '沒有資料');
	const caption = (b: { title: string; note?: string; from?: string[] }) => {
		const cut = (b.from ?? []).filter((name) => r.truncated.includes(name));
		return `<h3>${esc(b.title)}</h3>${cut.length ? `<p class="warn">${esc(L(`Incomplete: ${cut.join(', ')} hit its row limit.`, `不完整：${cut.join(', ')} 達到筆數上限。`))}</p>` : ''}${b.note ? `<p class="note">${esc(b.note)}</p>` : ''}`;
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
				`<tr><td class="empty">${noData}</td></tr>`
			}</tbody></table></div>`;
		const rows = b.rows.slice(0, b.limit ?? 10);
		const more = b.rows.length - rows.length;
		const scale = b.of || Math.max(1, ...rows.map(([, n]) => n));
		const body = rows
			.map(([label, n]) => `<tr><td class="label">${esc(label === '' ? L('(none)', '（無）') : label)}</td><td class="num">${esc(fmt(n))}</td><td class="num muted">${b.of ? pct(n, b.of) : ''}</td><td class="bar"><span style="width:${((n / scale) * 100).toFixed(1)}%"></span></td></tr>`)
			.join('');
		return `<div class="block">${caption(b)}<table>${body || `<tr><td class="empty">${noData}</td></tr>`}</table>${more > 0 ? `<p class="note">${L(`+${more} more`, `還有 ${more} 筆`)}</p>` : ''}</div>`;
	};
	return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(r.host)} ${L('traffic report', '流量報表')}</title>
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
<h1>${esc(r.host)} ${L('traffic report', '流量報表')}</h1>
<p>${esc(period(r.from, r.to))} · ${L(`${r.days} day${r.days === 1 ? '' : 's'}`, `${r.days} 天`)}${r.from.endsWith('T00:00:00Z') ? ' (UTC)' : ''} · ${L('checked', '產生於')} ${esc(r.checkedAt.slice(0, 16).replace('T', ' '))} UTC</p>
</header>
<nav>${sections.map((x, i) => `<a href="#s${i + 1}">${i + 1}. ${esc(x.title)}</a>`).join('')}</nav>
${sections
	.map((x, i) => `<section id="s${i + 1}"><h2>${i + 1}. ${esc(x.title)}</h2>${x.note ? `<p class="note">${esc(x.note)}</p>` : ''}<div class="blocks">${x.blocks.map(renderBlock).join('')}</div></section>`)
	.join('\n')}
<footer>${L('From the Cloudflare GraphQL Analytics API and the Search Console API.', '資料來源：Cloudflare GraphQL Analytics API 與 Search Console API。')}</footer>
</main>
</body>
</html>
`;
}
