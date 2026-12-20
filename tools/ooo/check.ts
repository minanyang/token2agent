// vendored from ooo v0.4.0 — do not edit here
// ooo check <distDir> [--live <baseUrl>]: post-build checks of every page, and of every file for forbidden strings.
// Errors exit 1; warnings never fail. With --live, the pages listed in dist are fetched from the live site instead.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { envForbidden, type Config, type Env } from './config.ts';
import { jsonLdBlocks, normalize, relLinks, robotsMeta, textWidth, title, visibleText } from './html.ts';
import { get } from './http.ts';

export type Page = { html: string; robotsHeader?: string };
export type Report = { errors: string[]; warnings: string[] };

// A node with only these keys refers to an entity declared elsewhere.
const REFERENCE_KEYS = new Set(['@id', '@type', 'name', 'url']);

/** "index.html" → "/", "a/b/index.html" → "/a/b/", "404.html" → "/404.html" (paths relative to dist, any separator). */
export const routeOf = (path: string) => `/${path.split(sep).join('/')}`.replace(/(^|\/)index\.html$/, '$1');

const isNotFoundPage = (route: string) => /^\/404(\.html|\/)$/.test(route);

function absolute(href: string): URL | undefined {
	try {
		const url = new URL(href);
		return /^https?:$/.test(url.protocol) ? url : undefined;
	} catch {
		return undefined;
	}
}

/** The route of an absolute URL on the site, or undefined when it is elsewhere. */
function routeOfUrl(url: URL, origin: string): string | undefined {
	if (url.origin !== origin) return undefined;
	try {
		return decodeURIComponent(url.pathname);
	} catch {
		return url.pathname;
	}
}

function* nodes(value: unknown): Generator<Record<string, unknown>> {
	if (Array.isArray(value)) for (const item of value) yield* nodes(item);
	else if (value && typeof value === 'object') {
		yield value as Record<string, unknown>;
		for (const child of Object.values(value)) yield* nodes(child);
	}
}

/** Every string value under one of `keys`, including strings in arrays under such a key. */
function* namedStrings(value: unknown, keys: Set<string>, key?: string): Generator<[string, string]> {
	if (Array.isArray(value)) for (const item of value) yield* namedStrings(item, keys, key);
	else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) yield* namedStrings(v, keys, k);
	else if (typeof value === 'string' && key && keys.has(key)) yield [key, value];
}

export function titleBody(text: string, suffix: RegExp | undefined) {
	return suffix ? text.replace(suffix, '') : text;
}

/** All page-level checks. `pages` maps a route to its HTML. */
export function checkPages(pages: Map<string, Page>, config: Config): Report {
	const errors: string[] = [];
	const warnings: string[] = [];
	const { origin } = config;
	const locales = new Set(config.locales.map((l) => l.toLowerCase()));
	const visibleKeys = new Set(config.jsonLd.visibleKeys);
	const shared = config.jsonLd.sharedIds && new Set(config.jsonLd.sharedIds);
	const declaredAnywhere = new Set<string>();
	const references: [string, string][] = [];
	const alternatesOf = (html: string) => relLinks(html, 'alternate').filter((a) => a.hreflang);

	for (const [route, { html, robotsHeader }] of pages) {
		const error = (message: string) => errors.push(`${route}: ${message}`);
		const self = new URL(route, origin).href;
		const robots = `${robotsMeta(html)},${(robotsHeader ?? '').toLowerCase()}`;
		const noindex = /\bnoindex\b|\bnone\b/.test(robots);
		const canonicals = relLinks(html, 'canonical').map((a) => a.href ?? '');

		const pageTitle = title(html);
		if (!pageTitle) error('no <title>');
		else {
			const body = titleBody(pageTitle, config.siteNameSuffix);
			const width = textWidth(body);
			if (width > config.titleWidthLimit)
				warnings.push(`${route}: long title, width ${width} > ${config.titleWidthLimit} without the site name: ${pageTitle}`);
		}

		// JSON-LD: parses, `<` escaped, @id references resolve, names visible.
		const blocks = jsonLdBlocks(html);
		if (config.jsonLd.singleBlock && blocks.length > 1) error(`${blocks.length} JSON-LD blocks, expected one @graph`);
		const text = visibleKeys.size ? visibleText(html) : '';
		const declaredHere = new Set<string>();
		const referencedHere: string[] = [];
		for (const block of blocks) {
			if (block.includes('<')) error('JSON-LD contains an unescaped "<" (escape it as \\u003c)');
			let data: unknown;
			try {
				data = JSON.parse(block);
			} catch (e) {
				error(`JSON-LD does not parse (${(e as Error).message})`);
				continue;
			}
			for (const node of nodes(data)) {
				const id = node['@id'];
				if (typeof id !== 'string') continue;
				if (Object.keys(node).every((key) => REFERENCE_KEYS.has(key))) referencedHere.push(id);
				else declaredHere.add(id);
			}
			for (const [key, value] of namedStrings(data, visibleKeys))
				if (!text.includes(normalize(value))) error(`JSON-LD ${key} "${value}" is not visible text on the page`);
		}
		for (const id of declaredHere) declaredAnywhere.add(id);
		if (shared) {
			const base = canonicals.length === 1 ? canonicals[0] : self;
			for (const id of referencedHere)
				if (!declaredHere.has(id) && !shared.has(id)) error(`JSON-LD @id ${id} is referenced but not declared on this page or shared`);
			for (const id of new Set([...declaredHere, ...referencedHere]))
				if (!shared.has(id) && !id.startsWith(base) && !id.startsWith(self)) error(`JSON-LD @id ${id} is neither under the page URL nor a shared id`);
		} else references.push(...referencedHere.map((id): [string, string] => [route, id]));

		if (isNotFoundPage(route)) {
			if (!noindex) error('the 404 page must be noindex');
			if (canonicals.length) error('the 404 page must have no canonical');
			continue;
		}
		if (noindex) {
			if (!config.noindexAllowed.some((re) => re.test(route))) error('noindex on a page that is not in noindexAllowed');
			continue;
		}

		if (config.requireMaxImagePreview && !robots.includes('max-image-preview:large')) error('missing max-image-preview:large');

		if (canonicals.length !== 1) error(`${canonicals.length} canonical links, expected 1`);
		else {
			const url = absolute(canonicals[0]);
			if (!url) error(`canonical ${canonicals[0]} is not an absolute URL`);
			else if (url.href !== self) error(`canonical ${canonicals[0]} is not ${self}`);
		}

		const alternates = alternatesOf(html);
		const languages = alternates.filter((a) => a.hreflang.toLowerCase() !== 'x-default');
		if (languages.length && !languages.some((a) => absolute(a.href ?? '')?.href === self)) error('the hreflang set does not include the page itself');
		for (const { hreflang, href = '' } of alternates) {
			if (locales.size && hreflang.toLowerCase() !== 'x-default' && !locales.has(hreflang.toLowerCase()))
				error(`hreflang ${hreflang} is not one of the configured locales`);
			const url = absolute(href);
			if (!url) {
				error(`hreflang ${hreflang} → ${href} is not an absolute URL`);
				continue;
			}
			const target = routeOfUrl(url, origin);
			const other = target === undefined ? undefined : pages.get(target);
			if (!other) error(`hreflang ${hreflang} → ${href} is not a built page`);
			else if (hreflang.toLowerCase() !== 'x-default' &&
				!alternatesOf(other.html).some((a) => a.hreflang.toLowerCase() !== 'x-default' && absolute(a.href ?? '')?.href === self))
				error(`hreflang ${hreflang} → ${href} does not link back`);
		}

		const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
		if (!h1s.length || !normalize(h1s[0][1].replace(/<[^>]+>/g, ''))) error('no H1 text in the HTML');
		else if (h1s.length > 1) warnings.push(`${route}: ${h1s.length} H1 elements`);

		const tables = [...html.matchAll(/<table\b[\s\S]*?<\/table>/gi)].filter((m) => !/<th\b/i.test(m[0])).length;
		if (tables) warnings.push(`${route}: ${tables} table(s) without <th> header cells`);
	}

	for (const [route, id] of references)
		if (!declaredAnywhere.has(id)) errors.push(`${route}: JSON-LD @id ${id} is referenced but declared on no page`);
	return { errors, warnings };
}

const asciiLower = (s: string) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());

/**
 * Lower-cased views of file contents to search: UTF-8 text, raw bytes, and UTF-16LE and UTF-16BE (image metadata)
 * decoded from both byte alignments, so UTF-16 text is found wherever it starts.
 */
export function haystacks(content: Buffer | string): string[] {
	if (typeof content === 'string') return [content.toLowerCase()];
	const views = [asciiLower(content.toString('latin1')), content.toString('utf8').toLowerCase()];
	for (const offset of [0, 1]) {
		const slice = content.subarray(offset, offset + ((content.length - offset) & ~1));
		views.push(slice.toString('utf16le').toLowerCase(), Buffer.from(slice).swap16().toString('utf16le').toLowerCase());
	}
	return views;
}

function found(views: string[], needle: string, isText: boolean): boolean {
	const lower = needle.toLowerCase();
	if (isText) return views[0].includes(lower);
	const bytes = asciiLower(Buffer.from(needle, 'utf8').toString('latin1'));
	return views[0].includes(bytes) || views.slice(1).some((view) => view.includes(lower));
}

/** Whether file contents contain `needle`, ignoring case, as UTF-8 text, raw bytes or UTF-16 of either byte order. */
export function containsString(content: Buffer | string, needle: string): boolean {
	return found(haystacks(content), needle, typeof content === 'string');
}

/** Issues for each file that contains a forbidden string. Strings in `hidden` (from OOO_FORBIDDEN) are never printed. */
export function forbiddenIssues(files: Iterable<[string, Buffer | string]>, forbidden: string[], hidden: string[] = []): string[] {
	const issues: string[] = [];
	const secret = new Set(hidden);
	for (const [path, content] of files) {
		const views = haystacks(content);
		for (const needle of forbidden)
			if (found(views, needle, typeof content === 'string'))
				issues.push(`${path}: contains ${secret.has(needle) ? 'a string from OOO_FORBIDDEN' : `the forbidden string "${needle}"`}`);
	}
	return issues;
}

function walk(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? walk(path) : [path];
	});
}

async function fetchPages(routes: string[], base: string): Promise<{ pages: Map<string, Page>; errors: string[] }> {
	const pages = new Map<string, Page>();
	const errors: string[] = [];
	let next = 0;
	await Promise.all(Array.from({ length: 6 }, async () => {
		while (next < routes.length) {
			const route = routes[next++];
			try {
				const res = await get(new URL(route, base), { timeoutMs: 30_000 });
				if (res.status !== 200) errors.push(`${route}: served with HTTP ${res.status}`);
				pages.set(route, { html: await res.text(), robotsHeader: res.headers.get('x-robots-tag') ?? undefined });
			} catch (e) {
				errors.push(`${route}: request failed (${(e as Error).message})`);
			}
		}
	}));
	return { pages: new Map([...pages].sort(([a], [b]) => a.localeCompare(b))), errors };
}

export async function runCheck(dist: string, config: Config, live?: string, env: Env = process.env): Promise<number> {
	const hidden = envForbidden(env);
	const forbidden = [...new Set([...config.forbiddenStrings, ...hidden])];
	if (hidden.length) console.log(`ooo check: ${hidden.length} forbidden string(s) from OOO_FORBIDDEN`);
	const files = walk(dist).sort();
	const htmlFiles = files.filter((f) => f.endsWith('.html'));
	const routes = htmlFiles.map((f) => routeOf(relative(dist, f)));
	let report: Report;
	let checked = routes.length;
	if (live) {
		// The 404 page is only reachable as the body of real 404s; smoke covers those.
		const fetched = await fetchPages(routes.filter((r) => !isNotFoundPage(r)), live);
		checked = fetched.pages.size;
		report = checkPages(fetched.pages, config);
		report.errors.unshift(...fetched.errors);
		report.errors.push(...forbiddenIssues([...fetched.pages].map(([route, page]) => [route, page.html]), forbidden, hidden));
	} else {
		const pages = new Map(routes.map((route, i) => [route, { html: readFileSync(htmlFiles[i], 'utf8') }]));
		report = checkPages(pages, config);
		report.errors.push(...forbiddenIssues(
			(function* () {
				for (const file of files) yield [`/${relative(dist, file).split(sep).join('/')}`, readFileSync(file)] as [string, Buffer];
			})(),
			forbidden,
			hidden,
		));
	}
	for (const line of report.warnings) console.log(`warning: ${line}`);
	for (const line of report.errors) console.log(`error: ${line}`);
	console.log(`ooo check: ${checked} pages${live ? ` served by ${live}` : ` and ${files.length} files`}, ${report.errors.length} errors, ${report.warnings.length} warnings`);
	return report.errors.length ? 1 : 0;
}
