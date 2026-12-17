// Checks the built site: the pages' head metadata, and every file for the author's full name.
// - Fails when a JSON-LD block doesn't parse, or when a node that only references an entity ({ @id } plus @type,
//   name or url) points to an @id that no page declares in full.
// - Fails when any built file contains the author's full legal name: the site names the author "Mian Yang"
//   (decided 2026-12-18). Only the LICENSE files in the repo carry the full name.
// - Warns (never fails) about long <title>s, measured without the site-name suffix ("｜Token2Agent", " | Token2Agent",
//   or Starlight's " | Token2Agent：…" on the 404 page): search results truncate the end, so only the body has to fit.
//   Past a width of 70 (70 Latin or 35 CJK characters) the body itself gets cut. Google sets no limit and the titles
//   put the distinguishing words first, so this is a heuristic (OOO Guide, 02-content §5.2).
// Usage: pnpm build && node scripts/check-html.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const REFERENCE_KEYS = new Set(['@id', '@type', 'name', 'url']);
export const TITLE_WIDTH_LIMIT = 70;
export const FULL_NAME = 'Min-An';

function* nodes(value) {
	if (Array.isArray(value)) for (const item of value) yield* nodes(item);
	else if (value && typeof value === 'object') {
		yield value;
		for (const child of Object.values(value)) yield* nodes(child);
	}
}

/** Problems in the JSON-LD of a set of pages: `pages` maps a route to its JSON-LD block texts. */
export function jsonLdIssues(pages) {
	const issues = [];
	const declared = new Set();
	const references = [];
	for (const [route, blocks] of pages) {
		for (const block of blocks) {
			let data;
			try {
				data = JSON.parse(block);
			} catch (error) {
				issues.push(`${route}: JSON-LD does not parse (${error.message})`);
				continue;
			}
			for (const node of nodes(data)) {
				if (typeof node['@id'] !== 'string') continue;
				if (Object.keys(node).every((key) => REFERENCE_KEYS.has(key))) references.push([route, node['@id']]);
				else declared.add(node['@id']);
			}
		}
	}
	for (const [route, id] of references) {
		if (!declared.has(id)) issues.push(`${route}: @id ${id} is referenced but declared on no page`);
	}
	return issues;
}

/** Problems from built files that contain the full name: `files` yields [path, contents (string or Buffer)]. */
export function fullNameIssues(files) {
	const issues = [];
	for (const [path, content] of files) if (content.includes(FULL_NAME)) issues.push(`${path}: contains "${FULL_NAME}"`);
	return issues;
}

/** Display width of a title: CJK characters and full-width punctuation count 2, everything else 1. */
export function titleWidth(title) {
	return [...title].reduce((width, char) => width + (/[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/.test(char) ? 2 : 1), 0);
}

/** A title without the site-name suffix; same pattern as og:title in src/routeData.ts. */
export function titleBody(title) {
	return title.replace(/\s*[|｜]\s*Token2Agent\b.*$/, '');
}

const decode = (text) =>
	text.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');

export function main(dist = 'dist') {
	const walk = (dir) =>
		readdirSync(dir).flatMap((name) => {
			const path = join(dir, name);
			return statSync(path).isDirectory() ? walk(path) : [path];
		});
	const files = walk(dist);
	const pages = new Map();
	const longTitles = [];
	for (const file of files.filter((f) => f.endsWith('.html'))) {
		const html = readFileSync(file, 'utf8');
		const route = '/' + file.slice(dist.length + 1).replace(/index\.html$/, '');
		pages.set(route, [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]));
		const title = decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
		const width = titleWidth(titleBody(title));
		if (width > TITLE_WIDTH_LIMIT) longTitles.push(`${route}: ${title} (width ${width} without the site name)`);
	}
	const issues = [...jsonLdIssues(pages), ...fullNameIssues((function* () {
		for (const file of files) yield [file, readFileSync(file)];
	})())];
	for (const line of longTitles) console.log(`warning: long title ${line}`);
	for (const issue of issues) console.log(issue);
	const blocks = [...pages.values()].reduce((sum, b) => sum + b.length, 0);
	console.log(`${pages.size} pages, ${blocks} JSON-LD blocks and ${files.length} files checked, ${issues.length} problems, ${longTitles.length} long titles`);
	return issues.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main());
