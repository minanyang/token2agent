// Prints what the site Worker recorded through Workers Analytics Engine: requests it handled (not /_astro or /pagefind
// assets), with what it served, Markdown content negotiation, .md and llms.txt fetches and language redirects. This is
// specific to this site's Worker, so it is not part of `pnpm traffic` (tools/ooo).
// The Worker writes one data point per request (worker/index.ts): blob1 path, blob3 what was served, blob4 user agent,
// blob5 "markdown" when Markdown was preferred, blob6 verified bot category, double1 status.
// Needs CLOUDFLARE_API_TOKEN with Account Analytics Read (`pnpm worker-log` reads ~/.config/ooo/cf-analytics-token);
// the account comes from the token2agent.com zone, or from CLOUDFLARE_ACCOUNT_ID.
// Usage: node scripts/worker-log.mjs [days]   (default 7)
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { crawlerName } from '../tools/ooo/traffic.ts';

const host = 'token2agent.com';
const dataset = 'token2agent_requests';

const total = (rows) => rows.reduce((n, r) => n + r.n, 0);
const tally = (rows, key) => {
	const totals = new Map();
	for (const r of rows) totals.set(key(r), (totals.get(key(r)) ?? 0) + r.n);
	return [...totals].sort((a, b) => b[1] - a[1]);
};
const agent = (r) => `${r.category || 'not verified'} › ${crawlerName(r.ua)}`;

/** Headline numbers and ranked lists from the three SQL results. */
export function summarize({ served, markdown, mdFiles }) {
	return {
		stats: {
			handled: total(served),
			askedForMarkdown: total(served.filter((r) => r.wants)),
			servedMarkdown: total(served.filter((r) => r.served === 'markdown')),
			mdFilesFetched: total(mdFiles),
			languageRedirects: total(served.filter((r) => r.served === 'redirect')),
		},
		byServed: tally(served, (r) => r.served),
		markdownByAgent: tally(markdown, agent),
		markdownPages: tally(markdown, (r) => r.path),
		mdFilesByAgent: tally(mdFiles, (r) => `${agent(r)} (${r.status})`),
	};
}

async function query(token, accountId, days) {
	const where = `timestamp > NOW() - INTERVAL '${days * 24}' HOUR`;
	const sql = async (q) => {
		const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/analytics_engine/sql`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${token}` },
			body: `${q} FORMAT JSON`,
		});
		if (!res.ok) throw new Error(`Analytics Engine SQL API failed (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
		return (await res.json()).data.map((r) => ({ ...r, n: Number(r.n) }));
	};
	// _sample_interval weights each row back to the number of requests it stands for.
	const n = 'SUM(_sample_interval) AS n';
	const [served, markdown, mdFiles] = await Promise.all([
		sql(`SELECT blob3 AS served, blob5 AS wants, blob6 AS category, ${n} FROM ${dataset} WHERE ${where} GROUP BY served, wants, category`),
		sql(`SELECT blob4 AS ua, blob6 AS category, blob1 AS path, ${n} FROM ${dataset} WHERE ${where} AND blob3 = 'markdown' GROUP BY ua, category, path ORDER BY n DESC LIMIT 1000`),
		sql(`SELECT blob4 AS ua, blob6 AS category, double1 AS status, ${n} FROM ${dataset} WHERE ${where} AND (blob1 LIKE '%.md' OR blob1 LIKE '%llms.txt') GROUP BY ua, category, status ORDER BY n DESC LIMIT 1000`),
	]);
	return { served, markdown, mdFiles };
}

async function accountFor(token) {
	if (process.env.CLOUDFLARE_ACCOUNT_ID) return process.env.CLOUDFLARE_ACCOUNT_ID;
	const res = await fetch(`https://api.cloudflare.com/client/v4/zones?name=${host}`, { headers: { Authorization: `Bearer ${token}` } });
	const id = (await res.json()).result?.[0]?.account?.id;
	if (!id) throw new Error(`No ${host} zone is visible to the token; set CLOUDFLARE_ACCOUNT_ID.`);
	return id;
}

export async function main(args = process.argv.slice(2)) {
	const days = Number(args[0] ?? 7);
	if (!(Number.isInteger(days) && days >= 1 && days <= 90)) throw new Error('Choose an integer number of days between 1 and 90.');
	const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
	if (!token) throw new Error('Set CLOUDFLARE_API_TOKEN to a token with Account Analytics Read.');
	const s = summarize(await query(token, await accountFor(token), days));
	const list = (title, rows, limit = 20) => {
		console.log(`\n${title}`);
		for (const [key, n] of rows.slice(0, limit)) console.log(`  ${n}  ${key}`);
	};
	console.log(`Worker log, last ${days} days`);
	console.log(`Requests handled ${s.stats.handled}; asked for Markdown ${s.stats.askedForMarkdown}; served Markdown ${s.stats.servedMarkdown}; .md and llms.txt fetched ${s.stats.mdFilesFetched}; language redirects ${s.stats.languageRedirects}`);
	list('Requests by what was served', s.byServed);
	list('Markdown served by negotiation, by agent', s.markdownByAgent);
	list('Pages served as Markdown', s.markdownPages);
	list('.md and llms.txt fetched by URL, by agent (status)', s.mdFilesByAgent);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
	main().catch((e) => {
		console.error(e.message);
		process.exitCode = 1;
	});
}
