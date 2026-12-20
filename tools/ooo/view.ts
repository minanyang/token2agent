// vendored from ooo v0.4.0 — do not edit here
// ooo view [--store <dir>] [--host 127.0.0.1] [--port 8767]
// A small read-only page over one site's daily traffic store (`ooo traffic --save`): pick a window and get the same
// report as `ooo traffic --html`, added up from the stored days. It never calls Cloudflare, so it needs no token;
// Search Console is fetched live when GSC_SERVICE_ACCOUNT_JSON is set. Run it where the store is, from the site's
// repo, and stop it when done; bind it to 127.0.0.1 and reach it from elsewhere through an SSH tunnel.
import { existsSync, readdirSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { parseArgs } from 'node:util';
import type { Config } from './config.ts';
import { buildReport, type Deps, defaultStore, parseOptions } from './traffic.ts';
import { renderHtml } from './traffic-html.ts';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const DAY_FILE = /^\d{4}-\d{2}-\d{2}\.json$/;
export const PRESETS = ['7', '30', '90', '365', 'all'];
const CACHE_MS = 10 * 60_000;

/** The stored dates, oldest first. */
export const storedDates = (store: string) => (existsSync(store) ? readdirSync(store).filter((f) => DAY_FILE.test(f)).map((f) => f.slice(0, 10)).sort() : []);

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** The bar above each report: the stored range, the window presets and an end date. */
export function toolbar(store: string, days: string, end: string): string {
	const dates = storedDates(store);
	const label = (d: string) => (d === 'all' ? 'all' : `${d} days`);
	const links = PRESETS.map((d) => (d === days ? `<strong>${label(d)}</strong>` : `<a href="${esc(`/?days=${d}${end ? `&end=${end}` : ''}`)}">${label(d)}</a>`)).join(' · ');
	return `<nav style="font:14px/1.6 system-ui,sans-serif;padding:8px 16px;border-bottom:1px solid #8884;display:flex;flex-wrap:wrap;gap:4px 24px">
<span>Stored: ${dates.length} days${dates.length ? `, ${dates[0]} to ${dates.at(-1)}` : ''}</span><span>${links}</span>
<form method="get" style="margin:0"><input type="hidden" name="days" value="${esc(days)}"><label>Ending before <input type="date" name="end" value="${esc(end)}"></label> <button>Show</button></form>
</nav>`;
}

export type ViewDeps = Pick<Deps, 'sitemaps' | 'google' | 'env' | 'now'>;

/** The report as HTML for `days` (a number or "all") ending before `end` (a date, or "" for today). */
export async function reportPage(config: Config, store: string, days: string, end: string, deps: ViewDeps = {}): Promise<string> {
	const now = deps.now ?? new Date();
	let count = days;
	if (days === 'all') {
		const first = storedDates(store)[0];
		if (!first) throw new Error('Nothing is stored yet; the daily job saves each complete day.');
		count = String(Math.max(1, daysBetween(first, end || now.toISOString().slice(0, 10))));
	}
	const options = parseOptions([count, '--store', store, '--from-store', ...(end ? ['--end', end] : [])], now);
	const report = await buildReport(config, options, { ...deps, offline: true });
	return renderHtml(report).replace(/<body([^>]*)>/i, (tag) => `${tag}${toolbar(store, days, end)}`);
}

const errorPage = (message: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cannot build the report</title><style>body{font:15px/1.5 system-ui,sans-serif;margin:0 auto;max-width:720px;padding:16px;color:#1f2328;background:#fff}
@media (prefers-color-scheme:dark){body{color:#e6edf3;background:#0d1117}a{color:#4493f8}}</style></head>
<body><p>${esc(message)}</p><p><a href="/">Back</a></p></body></html>`;

export function startServer(config: Config, store: string, host: string, port: number, deps: ViewDeps = {}): Server {
	const cache = new Map<string, { at: number; html: string }>();
	return createServer(async (req, res) => {
		const send = (status: number, html: string) => {
			res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
			res.end(html);
		};
		const url = new URL(req.url ?? '/', 'http://localhost');
		if (req.method !== 'GET') return send(405, errorPage('This page is read-only.'));
		if (url.pathname !== '/') return send(404, errorPage('Not found.'));
		const days = url.searchParams.get('days') || '30';
		const end = url.searchParams.get('end') || '';
		const key = `${days}|${end}`;
		const hit = cache.get(key);
		if (hit && Date.now() - hit.at < CACHE_MS && !url.searchParams.has('refresh')) return send(200, hit.html);
		try {
			const html = await reportPage(config, store, days, end, deps);
			cache.set(key, { at: Date.now(), html });
			send(200, html);
		} catch (error) {
			send(400, errorPage((error as Error).message));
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
