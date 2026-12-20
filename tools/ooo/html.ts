// vendored from ooo v0.3.0 — do not edit here
// Small HTML readers for built pages. Regex-based on purpose: the input is the site's own generated HTML.

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function decode(text: string): string {
	return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
		if (entity[0] === '#') {
			const code = entity[1] === 'x' || entity[1] === 'X' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
			return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
		}
		return NAMED[entity.toLowerCase()] ?? whole;
	});
}

export const normalize = (text: string) => decode(text).replace(/\s+/g, ' ').trim().toLowerCase();

/** Attributes of one start tag, names lower-cased, values decoded. */
export function attributes(tag: string): Record<string, string> {
	const attrs: Record<string, string> = {};
	const body = tag.replace(/^<[^\s>/]+/, '').replace(/\/?>$/, '');
	for (const m of body.matchAll(/([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+)))?/g)) {
		attrs[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '');
	}
	return attrs;
}

export const head = (html: string) => /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html)?.[1] ?? '';

export const startTags = (html: string, name: string) =>
	(html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) ?? []).map(attributes);

export const title = (html: string) => {
	const m = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(head(html) || html);
	return m ? decode(m[1]).replace(/\s+/g, ' ').trim() : undefined;
};

/** Lower-cased robots directives from <meta name="robots"> and <meta name="googlebot">. */
export const robotsMeta = (html: string) =>
	startTags(head(html), 'meta')
		.filter((a) => /^(robots|googlebot)$/i.test(a.name ?? ''))
		.map((a) => (a.content ?? '').toLowerCase())
		.join(',');

export const relLinks = (html: string, rel: string) =>
	startTags(head(html), 'link').filter((a) => (a.rel ?? '').toLowerCase().split(/\s+/).includes(rel));

/** The text a reader sees: the body without scripts, styles and templates. */
export function visibleText(html: string): string {
	const body = html.replace(/<head\b[\s\S]*?<\/head>/i, '').replace(/<(script|style|template|noscript)\b[\s\S]*?<\/\1>/gi, ' ');
	return normalize(body.replace(/<[^>]+>/g, ' '));
}

export const jsonLdBlocks = (html: string) =>
	[...html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);

// Hangul Jamo, CJK radicals to Yi, Hangul syllables, CJK compatibility, vertical forms, full-width forms,
// and the supplementary ideograph planes count as two columns.
const WIDE = /[ᄀ-ᅟ⺀-꓏가-힯豈-﫿︰-﹏＀-｠￠-￦\u{20000}-\u{3FFFD}]/u;

/** Display width: CJK and full-width characters count 2, everything else 1. */
export const textWidth = (text: string) => [...text].reduce((width, char) => width + (WIDE.test(char) ? 2 : 1), 0);
