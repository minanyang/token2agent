// Sends readers whose browser prefers Simplified Chinese to the /zh-cn/ pages and readers who prefer a language other
// than Chinese to the English pages, once per visit, and serves the Markdown edition of a page to clients that ask
// for it. Everything else is the static Astro build, served
// unchanged from the ASSETS binding.
//
// - A request that prefers `text/markdown` over `text/html` (AI agents; browsers never send it) gets the page's `.md`
//   file (src/pages/[...slug].md.ts), or llms.txt for the home pages, for the URL it asked for: no language redirect.
// - Every HTML page points to its Markdown edition with a `Link: rel="alternate"` header.
// - Known crawlers are never redirected: search engines and AI tools rely on hreflang, so every URL must serve
//   its own page to them.
// - An explicit choice in the language picker (cookie `t2a-lang`, set in src/components/LanguageSelect.astro) wins.
// - Without the cookie, the top `Accept-Language` entry decides: `zh-CN`, `zh-SG` and `zh-Hans*` go to /zh-cn/; other
//   `zh*`, `*` or no header (most crawlers) stay on zh-TW, so search engines keep indexing the root locale.
// - Only root-locale pages are redirected; /en/ and /zh-cn/ pages and files (anything with an extension) never are.
// - A page URL without its trailing slash gets a permanent 308 to the slash form (the canonical one); the assets
//   binding's own redirect is a temporary 307, which search engines don't take as a canonical signal. A page served
//   from a file without the slash (/404 from dist/404.html) is left alone.
// - A path starting with `//` or containing `\` gets a 308 to its collapsed form. Every Location the Worker sets is an
//   absolute URL on the request's own origin.
// - A `.md` file requested directly names its HTML page as canonical, like the negotiated Markdown response.
// - HTTPS responses carry HSTS (http:// is redirected to https:// by the zone's Always Use HTTPS setting).

type Env = {
	ASSETS: { fetch(request: Request | URL): Promise<Response> };
	// Workers Analytics Engine dataset; absent in environments without the binding.
	TRAFFIC?: { writeDataPoint(point: { indexes?: string[]; blobs?: string[]; doubles?: number[] }): void };
};
type RequestCf = { country?: string; verifiedBotCategory?: string };

const COOKIE = 't2a-lang';

// Search engine and AI crawlers/fetchers, matched on the User-Agent. `bot\b` covers Googlebot, bingbot, GPTBot,
// OAI-SearchBot, ClaudeBot, PerplexityBot, Applebot and most others; the rest are user-triggered AI fetchers.
const CRAWLER = /bot\b|crawler|spider|slurp|Google-InspectionTool|ChatGPT-User|Claude-User|Perplexity-User|meta-externalagent/i;

// Parses a header of comma-separated values with optional `;q=` weights (Accept, Accept-Language), lowercased.
function weighted(header: string | null): { value: string; q: number }[] {
	if (!header) return [];
	return header
		.split(',')
		.map((part) => {
			const [value = '', ...params] = part.trim().split(';');
			const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
			return { value: value.trim().toLowerCase(), q: q ? Number(q.slice(2)) : 1 };
		})
		.filter((l) => l.value && l.q > 0);
}

function topLanguage(header: string | null): string | undefined {
	return weighted(header).sort((a, b) => b.q - a.q)[0]?.value;
}

// The URL prefix of the edition a reader of a root-locale page should be sent to, or undefined to stay on zh-TW.
function preferredEdition(request: Request): '/en' | '/zh-cn' | undefined {
	if (CRAWLER.test(request.headers.get('User-Agent') ?? '')) return undefined;
	const cookie = request.headers.get('Cookie')?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))?.[1];
	if (cookie) return cookie === 'en' ? '/en' : cookie === 'zh-CN' ? '/zh-cn' : undefined;
	const top = topLanguage(request.headers.get('Accept-Language'));
	if (top === undefined || top === '*') return undefined;
	if (/^zh-(cn|sg|hans)\b/.test(top)) return '/zh-cn';
	return top.startsWith('zh') ? undefined : '/en';
}

function wantsMarkdown(request: Request): boolean {
	const types = weighted(request.headers.get('Accept'));
	const q = (type: string) => types.find((t) => t.value === type)?.q ?? 0;
	return q('text/markdown') > 0 && q('text/markdown') >= q('text/html');
}

// /stages/s06-llm-api/ → /stages/s06-llm-api.md; the home pages map to their llms.txt.
function markdownPath(pathname: string): string {
	const page = pathname.replace(/\/$/, '');
	if (page === '') return '/llms.txt';
	if (page === '/en' || page === '/zh-cn') return `${page}/llms.txt`;
	return `${page}.md`;
}

// One data point per request for scripts/analytics.mjs; no IP address is stored. Read with the SQL API, where blob1..9
// and double1 follow the order below.
function record(env: Env, request: Request, response: Response, served: string): void {
	if (!env.TRAFFIC) return;
	const url = new URL(request.url);
	const cf = (request as Request & { cf?: RequestCf }).cf;
	let referer = '';
	try {
		referer = new URL(request.headers.get('Referer') ?? '').hostname;
	} catch {}
	env.TRAFFIC.writeDataPoint({
		indexes: [served],
		blobs: [
			url.pathname.slice(0, 512),
			request.method,
			served,
			(request.headers.get('User-Agent') ?? '').slice(0, 512),
			wantsMarkdown(request) ? 'markdown' : '',
			cf?.verifiedBotCategory ?? '',
			cf?.country ?? '',
			referer,
			topLanguage(request.headers.get('Accept-Language')) ?? '',
		],
		doubles: [response.status],
	});
}

// One day to start; raise to a year (31536000) once every response is confirmed on HTTPS. No includeSubDomains.
const HSTS = 'max-age=86400';

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const { response, served } = await handle(request, env);
		// Logging must never break a response.
		try {
			record(env, request, response, served);
		} catch {}
		if (new URL(request.url).protocol !== 'https:') return response;
		const secured = new Response(response.body, response);
		secured.headers.set('Strict-Transport-Security', HSTS);
		return secured;
	},
};

// What the request was served: the Markdown edition, a language redirect, a page, or a file.
async function handle(request: Request, env: Env): Promise<{ response: Response; served: string }> {
	const url = new URL(request.url);
	const { pathname } = url;
	const isPage = !/\.[a-z0-9]+$/i.test(pathname);
	const isRootPage = isPage && !/^\/(en|zh-cn)(\/|$)/.test(pathname);
	const isRead = request.method === 'GET' || request.method === 'HEAD';

	// The Worker gets `//host/x` and `/\host/x` unnormalised. As a relative Location, or resolved against the origin,
	// such a path points to another host, so collapse its slashes before any of the code below builds a URL from it.
	if (pathname.startsWith('//') || pathname.includes('\\')) {
		const location = `${url.origin}${pathname.replace(/[\\/]+/g, '/')}${url.search}`;
		return { response: new Response(null, { status: 308, headers: { Location: location } }), served: 'redirect' };
	}

	if (isPage && isRead && wantsMarkdown(request)) {
		const markdown = await env.ASSETS.fetch(new URL(markdownPath(pathname), url));
		if (markdown.ok) {
			const response = new Response(markdown.body, {
				headers: {
					'Content-Type': 'text/markdown; charset=utf-8',
					Link: `<${url.origin}${pathname.replace(/\/?$/, '/')}>; rel="canonical"`,
					Vary: 'Accept',
				},
			});
			return { response, served: 'markdown' };
		}
	}

	// A file page such as /404 (dist/404.html) is served without the slash, and the assets binding would 307 /404/
	// back to /404, so only redirect when the slashless URL isn't a file. The probe runs only for slashless pages.
	if (isPage && isRead && !pathname.endsWith('/')) {
		const file = await env.ASSETS.fetch(new Request(url, { method: 'HEAD', redirect: 'manual' }));
		if (!file.ok) {
			const response = new Response(null, { status: 308, headers: { Location: `${url.origin}${pathname}/${url.search}` } });
			return { response, served: 'redirect' };
		}
	}

	const edition = isRootPage && isRead ? preferredEdition(request) : undefined;
	if (edition) {
		const response = new Response(null, {
			status: 302,
			headers: { Location: `${url.origin}${edition}${pathname}${url.search}`, Vary: 'Accept, Accept-Language, Cookie' },
		});
		return { response, served: 'redirect' };
	}

	const response = await env.ASSETS.fetch(request);
	if (pathname.endsWith('.md') && response.ok) {
		const markdown = new Response(response.body, response);
		markdown.headers.set('Link', `<${url.origin}${pathname.slice(0, -'.md'.length)}/>; rel="canonical"`);
		return { response: markdown, served: 'file' };
	}
	if (!isPage) return { response, served: 'file' };
	const page = new Response(response.body, response);
	page.headers.append('Vary', isRootPage ? 'Accept, Accept-Language, Cookie' : 'Accept');
	if (response.ok) page.headers.append('Link', `<${markdownPath(pathname)}>; rel="alternate"; type="text/markdown"`);
	return { response: page, served: 'page' };
}
