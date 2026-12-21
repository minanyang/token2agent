// vendored from ooo v0.5.0 — do not edit here
// ooo view [--store <dir>] [--host 127.0.0.1] [--port 8767]
// A small read-only page over one site's daily traffic store (`ooo traffic --save`): pick a window and get the same
// report as `ooo traffic --html`, added up from the stored days. It never calls Cloudflare, so it needs no token;
// Search Console is fetched live when GSC_SERVICE_ACCOUNT_JSON is set. Run it where the store is, from the site's
// repo, and stop it when done; bind it to 127.0.0.1 and reach it from elsewhere through an SSH tunnel.
import { existsSync, readdirSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { parseArgs } from 'node:util';
import type { Config } from './config.ts';
import { shiftDate } from './gsc.ts';
import { buildReport, type Deps, defaultStore, parseOptions, type TrafficReport } from './traffic.ts';
import { LANGS, type Lang, renderHtml } from './traffic-html.ts';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const DAY_FILE = /^\d{4}-\d{2}-\d{2}\.json$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const PRESETS = ['7', '30', '90', '365', 'all'];
const CACHE_MS = 10 * 60_000;
const LANG_COOKIE = 'ooo_lang';

/** The stored dates, oldest first. */
export const storedDates = (store: string) => (existsSync(store) ? readdirSync(store).filter((f) => DAY_FILE.test(f)).map((f) => f.slice(0, 10)).sort() : []);

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** The window the page asks for: a preset (`days`, ending today) or a custom range of whole days, both ends included. */
export type Selection = { days: string } | { from: string; to: string };

/** The language from ?lang, then the remembered cookie, then the browser's Accept-Language. */
export function pickLang(query: string | null, cookie: string | undefined, accept: string | undefined): Lang {
	const known = (v: string | null | undefined) => LANGS.find((l) => l.toLowerCase() === v?.toLowerCase());
	const saved = cookie?.split(';').map((c) => c.trim().split('=')).find(([k]) => k === LANG_COOKIE)?.[1];
	return known(query) ?? known(saved) ?? (/^\s*zh/i.test(accept ?? '') ? 'zh-TW' : 'en');
}

const TOOLBAR_CSS = `<style>
.viewbar { position: sticky; top: 0; z-index: 10; background: color-mix(in srgb, var(--bg) 88%, transparent); backdrop-filter: blur(8px); border-bottom: 1px solid var(--line); }
.viewbar .in { max-width: 1180px; margin: 0 auto; padding: 10px 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; font-size: 13px; }
.viewbar .site { font-weight: 600; font-size: 14px; }
.viewbar .site small { display: block; font-weight: 400; color: var(--muted); font-size: 12px; }
.viewbar .grow { flex: 1; }
.seg { display: inline-flex; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; background: var(--card); }
.seg a, .seg span { padding: 5px 11px; color: var(--text); text-decoration: none; border-left: 1px solid var(--line); white-space: nowrap; }
.seg > :first-child { border-left: 0; }
.seg a:hover { background: var(--bar-bg); }
.seg .on { background: var(--bar); color: var(--card); font-weight: 600; }
.range { display: inline-flex; align-items: center; gap: 6px; margin: 0; }
.range input, .range button { font: inherit; color: var(--text); background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 4px 8px; }
.range input:focus-visible, .range button:focus-visible, .seg a:focus-visible { outline: 2px solid var(--bar); outline-offset: 1px; }
.range.on input { border-color: var(--bar); }
.range button { cursor: pointer; }
.range button:hover { background: var(--bar-bg); }
.viewbar .refresh { color: var(--muted); text-decoration: none; font-size: 18px; line-height: 1; }
.viewbar .refresh:hover { color: var(--text); }
section { scroll-margin-top: 72px; }
@media (max-width: 640px) { .viewbar { position: static; } .viewbar .grow { display: none; } }
</style>`;

/** The bar above each report: the site and stored range, window presets, a custom date range and the language. */
export function toolbar(host: string, store: string, sel: Selection, shown: { from: string; to: string }, lang: Lang): string {
	const zh = lang === 'zh-TW';
	const L = (en: string, zhText: string) => (zh ? zhText : en);
	const dates = storedDates(store);
	const custom = !('days' in sel);
	const presetLabel = (d: string) => (d === 'all' ? L('All', '全部') : L(`${d} days`, `${d} 天`));
	const presets = PRESETS.map((d) =>
		!custom && sel.days === d ? `<span class="on" aria-current="true">${presetLabel(d)}</span>` : `<a href="${esc(`/?days=${d}`)}">${presetLabel(d)}</a>`,
	).join('');
	const here = custom ? `from=${sel.from}&to=${sel.to}` : `days=${sel.days}`;
	const langs = LANGS.map((l) => {
		const name = l === 'zh-TW' ? '中文' : 'EN';
		return l === lang ? `<span class="on" aria-current="true">${name}</span>` : `<a href="${esc(`/?${here}&lang=${l}`)}" hreflang="${l}">${name}</a>`;
	}).join('');
	const stored = dates.length ? L(`${dates.length} days stored, ${dates[0]} – ${dates.at(-1)}`, `已存 ${dates.length} 天：${dates[0]} – ${dates.at(-1)}`) : L('Nothing stored yet', '還沒有存檔');
	const bounds = dates.length ? ` min="${dates[0]}" max="${dates.at(-1)}"` : '';
	return `<div class="viewbar"><div class="in">
<div class="site">${esc(host)}<small>${esc(stored)}</small></div>
<span class="grow"></span>
<div class="seg" role="group" aria-label="${L('Window', '期間')}">${presets}</div>
<form class="range${custom ? ' on' : ''}" method="get" action="/"><label>${L('From', '從')} <input type="date" name="from" value="${esc(shown.from)}"${bounds} required></label>
<span>–</span><label>${L('to', '到')} <input type="date" name="to" value="${esc(shown.to)}"${bounds} required></label><button>${L('Show', '套用')}</button></form>
<div class="seg" role="group" aria-label="${L('Language', '語言')}">${langs}</div>
<a class="refresh" href="${esc(`/?${here}&refresh=1`)}" title="${L('Rebuild the report, skipping the 10-minute cache', '重新產生報表，略過 10 分鐘的快取')}" aria-label="${L('Refresh', '重新整理')}">↻</a>
</div></div>`;
}

export type ViewDeps = Pick<Deps, 'sitemaps' | 'google' | 'env' | 'now'>;

/** The report window as `ooo traffic --from-store` takes it: a number of days ending before `end` ("" for today). */
function toWindow(store: string, sel: Selection, now: Date): { count: string; end: string } {
	if ('from' in sel) {
		if (!DATE.test(sel.from) || !DATE.test(sel.to) || !Number.isFinite(Date.parse(sel.from)) || !Number.isFinite(Date.parse(sel.to)))
			throw new Error('Dates must look like YYYY-MM-DD.');
		if (sel.from > sel.to) throw new Error('The start date must not be after the end date.');
		return { count: String(daysBetween(sel.from, sel.to) + 1), end: shiftDate(sel.to, 1) };
	}
	if (sel.days !== 'all') return { count: sel.days, end: '' };
	const first = storedDates(store)[0];
	if (!first) throw new Error('Nothing is stored yet; the daily job saves each complete day.');
	return { count: String(Math.max(1, daysBetween(first, now.toISOString().slice(0, 10)))), end: '' };
}

/** The report as HTML for the selected window, in `lang`, with the toolbar on top. */
export async function reportPage(config: Config, store: string, sel: Selection, lang: Lang = 'en', deps: ViewDeps = {}): Promise<string> {
	const now = deps.now ?? new Date();
	const { count, end } = toWindow(store, sel, now);
	const options = parseOptions([count, '--store', store, '--from-store', ...(end ? ['--end', end] : [])], now);
	const report: TrafficReport = await buildReport(config, options, { ...deps, offline: true });
	const shown = { from: report.from.slice(0, 10), to: shiftDate(report.to.slice(0, 10), -1) };
	return renderHtml(report, lang)
		.replace('</head>', `${TOOLBAR_CSS}\n</head>`)
		.replace(/<body([^>]*)>/i, (tag) => `${tag}${toolbar(report.host, store, sel, shown, lang)}`);
}

const errorPage = (message: string, lang: Lang) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${lang === 'zh-TW' ? '無法產生報表' : 'Cannot build the report'}</title><style>body{font:15px/1.5 system-ui,sans-serif;margin:0 auto;max-width:720px;padding:16px;color:#1f2328;background:#fff}
@media (prefers-color-scheme:dark){body{color:#e6edf3;background:#0d1117}a{color:#4493f8}}</style></head>
<body><p>${esc(message)}</p><p><a href="/">${lang === 'zh-TW' ? '回到報表' : 'Back'}</a></p></body></html>`;

export function startServer(config: Config, store: string, host: string, port: number, deps: ViewDeps = {}): Server {
	const cache = new Map<string, { at: number; html: string }>();
	return createServer(async (req, res) => {
		const url = new URL(req.url ?? '/', 'http://localhost');
		const lang = pickLang(url.searchParams.get('lang'), req.headers.cookie, req.headers['accept-language']);
		const send = (status: number, html: string) => {
			const headers: Record<string, string> = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' };
			if (url.searchParams.has('lang')) headers['set-cookie'] = `${LANG_COOKIE}=${lang}; Path=/; Max-Age=31536000; SameSite=Lax`;
			res.writeHead(status, headers);
			res.end(html);
		};
		if (req.method !== 'GET') return send(405, errorPage(lang === 'zh-TW' ? '這個頁面是唯讀的。' : 'This page is read-only.', lang));
		if (url.pathname !== '/') return send(404, errorPage(lang === 'zh-TW' ? '找不到頁面。' : 'Not found.', lang));
		const q = url.searchParams;
		const sel: Selection = q.has('from') || q.has('to') ? { from: q.get('from') ?? '', to: q.get('to') ?? '' } : { days: q.get('days') || '30' };
		const key = `${JSON.stringify(sel)}|${lang}`;
		const hit = cache.get(key);
		if (hit && Date.now() - hit.at < CACHE_MS && !q.has('refresh')) return send(200, hit.html);
		try {
			const html = await reportPage(config, store, sel, lang, deps);
			cache.set(key, { at: Date.now(), html });
			send(200, html);
		} catch (error) {
			send(400, errorPage((error as Error).message, lang));
		}
	}).listen(port, host);
}

export const USAGE = 'Usage: ooo view [--store <dir>] [--host 127.0.0.1] [--port 8767]';

export async function runView(config: Config, args: string[]): Promise<number> {
	const { values } = parseArgs({
		args,
		options: { store: { type: 'string' }, host: { type: 'string', default: '127.0.0.1' }, port: { type: 'string', default: '8767' }, help: { type: 'boolean' } },
	});
	if (values.help) {
		console.log(USAGE);
		return 0;
	}
	const store = values.store ?? defaultStore(config);
	const port = Number(values.port);
	if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('--port must be a port number.');
	const server = startServer(config, store, values.host, port);
	await new Promise<void>((ok, fail) => server.once('listening', ok).once('error', fail));
	const dates = storedDates(store);
	console.log(`ooo view: http://${values.host}:${port}/ (${new URL(config.origin).hostname}, ${dates.length} stored days; Ctrl-C stops it)`);
	await new Promise(() => {}); // serve until stopped
	return 0;
}
