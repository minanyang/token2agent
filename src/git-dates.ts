// Page dates from git history, shown as "last updated" and emitted as JSON-LD datePublished/dateModified and as the
// sitemap's <lastmod>.
// - published: the commit that added the file.
// - modified: the newest commit, skipping the ones listed in .date-ignore-revs (link removals, typo fixes and other
//   edits that don't change what a page teaches), so a page doesn't look fresher than its content is.
// Every locale shows the dates in Taiwan time (decided 2026-12-18), and JSON-LD and <time datetime> use the +08:00
// offset so their date part is the date shown: a commit at 2026-11-07T23:56Z is 2026-11-08. The sitemap keeps UTC
// (@astrojs/sitemap normalizes <lastmod>); it is the same instant as a full timestamp.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

type PageDates = { published: Date; modified: Date };

function load(): Map<string, PageDates> {
	const ignored = readFileSync('.date-ignore-revs', 'utf8')
		.split('\n')
		.map((line) => line.replace(/#.*/, '').trim())
		.filter(Boolean);
	const log = execSync('git log --format=commit:%H:%ct --name-only -- src/content/docs', {
		encoding: 'utf8',
		maxBuffer: 64 * 1024 * 1024,
	});
	const dates = new Map<string, { published: Date; modified?: Date }>();
	let hash = '';
	let date = new Date(0);
	// Newest commit first: the last commit seen for a file is the one that added it.
	for (const line of log.split('\n')) {
		const commit = line.match(/^commit:(\w+):(\d+)$/);
		if (commit) {
			hash = commit[1]!;
			date = new Date(Number(commit[2]) * 1000);
			continue;
		}
		if (!line) continue;
		const page = dates.get(line) ?? { published: date };
		page.published = date;
		if (!page.modified && !ignored.some((rev) => hash.startsWith(rev))) page.modified = date;
		dates.set(line, page);
	}
	return new Map([...dates].map(([file, d]) => [file, { published: d.published, modified: d.modified ?? d.published }]));
}

export const TIME_ZONE = 'Asia/Taipei';

/** A page date as readers see it, the same format as Starlight's "Last updated" (2026年11月8日, Nov 8, 2026). */
export function formatDate(date: Date, lang: string | undefined): string {
	return date.toLocaleDateString(lang, { dateStyle: 'medium', timeZone: TIME_ZONE });
}

/** An ISO 8601 timestamp in Taiwan time (2026-11-08T07:56:59+08:00). Taiwan has no daylight saving time. */
export function toTaipeiISO(date: Date): string {
	return new Date(date.getTime() + 8 * 3_600_000).toISOString().replace(/\.\d{3}Z$/, '+08:00');
}

let cache: Map<string, PageDates> | undefined;

/** Dates for a docs file (`src/content/docs/…`, relative to the repo root), or undefined if it isn't committed yet. */
export function pageDates(filePath: string): PageDates | undefined {
	cache ??= load();
	return cache.get(filePath);
}

/** The modified date of the docs page a URL is built from (the sitemap's <lastmod>), or undefined for other routes. */
export function modifiedForUrl(url: string): Date | undefined {
	const base = `src/content/docs/${new URL(url).pathname.replace(/^\/|\/$/g, '') || 'index'}`;
	for (const file of [`${base}.md`, `${base}.mdx`, `${base}/index.md`, `${base}/index.mdx`]) {
		const dates = pageDates(file);
		if (dates) return dates.modified;
	}
	return undefined;
}
