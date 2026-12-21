// vendored from ooo v0.5.0 — do not edit here
// ooo: shared SEO checks for static sites. Runs on Node 24+ without a build step or dependencies.
import { setDefaultResultOrder } from 'node:dns';
import { parseArgs } from 'node:util';
import { loadConfig } from './config.ts';

const USAGE = `Usage: node <dir>/cli.ts <command> [options]

Commands:
  check <distDir> [--live <baseUrl>]   post-build checks of every page and file (errors exit 1)
  smoke <baseUrl> [--dist <dir>] [--article <path>]... [--tries n] [--delay s]
                                       read the deployed site back, retrying (errors exit 1)
  indexnow [url ...] [--file <list|->] [--sitemap] [--dry-run] [--strict]
                                       submit changed URLs to IndexNow (exits 0 unless --strict)
  gsc [days] [--targets] [--inspect] [--end YYYY-MM-DD] [--output file.json]
                                       read-only Search Console report (key in GSC_SERVICE_ACCOUNT_JSON)
  traffic [days] [--end <time>] [--output file.json] [--html file.html] [--inspect] [--save] [--from-store] [--store <dir>]
                                       Cloudflare traffic report: people, bots, AI crawlers, scanners, Web Vitals,
                                       plus Search Console when its key is set (token in CLOUDFLARE_API_TOKEN);
                                       --save keeps each complete day, --from-store reports from the kept days
                                       (in .ooo/traffic/daily next to the config, or --store <dir>)
  view [--store <dir>] [--host 127.0.0.1] [--port 8767]
                                       read-only page over this site's stored days, until stopped (no token)
  sync <targetRepo> [--dest tools/ooo] [--forbid <text>]...
                                       copy this tool into a site repo
  version                              print the version

Options for every command:
  --config <file>   config file (default: ooo.config.json)
  --ipv4first       resolve IPv4 addresses first (for runners with broken IPv6)

Environment:
  OOO_FORBIDDEN     comma-separated forbidden strings for check and sync, added to forbiddenStrings; never printed
  CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID (optional)   for traffic; never printed`;

const common = { config: { type: 'string', default: 'ooo.config.json' }, ipv4first: { type: 'boolean' } } as const;

async function main(argv: string[]): Promise<number> {
	const [command, ...rest] = argv;
	if (!command || command === 'help' || command === '--help' || command === '-h') {
		console.log(USAGE);
		return command ? 0 : 1;
	}
	if (rest.includes('--help') || rest.includes('-h')) {
		console.log(USAGE);
		return 0;
	}
	if (command === 'version' || command === '--version') {
		const { version } = await import('./sync.ts');
		console.log(version());
		return 0;
	}
	const parse = <T extends Record<string, { type: 'string' | 'boolean'; multiple?: boolean; default?: string }>>(options: T, positionals = true) =>
		parseArgs({ args: rest, allowPositionals: positionals, strict: true, options: { ...common, ...options } });

	switch (command) {
		case 'check': {
			const { values, positionals } = parse({ live: { type: 'string' } });
			if (values.ipv4first) setDefaultResultOrder('ipv4first');
			if (positionals.length !== 1) throw new Error('ooo check needs exactly one dist directory');
			const { runCheck } = await import('./check.ts');
			return runCheck(positionals[0], loadConfig(values.config), values.live);
		}
		case 'smoke': {
			const { values, positionals } = parse({
				dist: { type: 'string' }, article: { type: 'string', multiple: true }, tries: { type: 'string' }, delay: { type: 'string' },
			});
			if (values.ipv4first) setDefaultResultOrder('ipv4first');
			if (positionals.length !== 1) throw new Error('ooo smoke needs exactly one base URL');
			const config = loadConfig(values.config);
			const { runSmoke } = await import('./smoke.ts');
			const tries = values.tries === undefined ? config.smoke.tries : Number(values.tries);
			const delaySeconds = values.delay === undefined ? config.smoke.delaySeconds : Number(values.delay);
			if (!Number.isInteger(tries) || tries < 1 || !(delaySeconds >= 0)) throw new Error('--tries must be an integer >= 1 and --delay a number >= 0');
			return runSmoke(positionals[0].replace(/\/$/, ''), config, { dist: values.dist, articles: values.article ?? [], tries, delaySeconds });
		}
		case 'indexnow': {
			const { values, positionals } = parse({
				file: { type: 'string' }, sitemap: { type: 'boolean' }, 'dry-run': { type: 'boolean' }, strict: { type: 'boolean' },
			});
			if (values.ipv4first) setDefaultResultOrder('ipv4first');
			const { runIndexNow } = await import('./indexnow.ts');
			try {
				const ok = await runIndexNow(loadConfig(values.config), {
					urls: positionals, file: values.file, sitemap: Boolean(values.sitemap), dryRun: Boolean(values['dry-run']),
				});
				return ok || !values.strict ? 0 : 1;
			} catch (error) {
				console.log(`IndexNow: failed (${(error as Error).message})`);
				return values.strict ? 1 : 0;
			}
		}
		case 'gsc':
		case 'traffic':
		case 'view': {
			// gsc, traffic and view have their own options; take the common ones out first.
			const { values } = parseArgs({ args: rest, allowPositionals: true, strict: false, options: common });
			if (values.ipv4first) setDefaultResultOrder('ipv4first');
			const own = rest.filter((arg, i) => !['--config', '--ipv4first'].includes(arg) && rest[i - 1] !== '--config' && !arg.startsWith('--config='));
			if (command === 'view') {
				const { runView } = await import('./view.ts');
				return runView(loadConfig(String(values.config)), own);
			}
			if (command === 'traffic') {
				const { runTraffic } = await import('./traffic.ts');
				return runTraffic(loadConfig(String(values.config)), own);
			}
			const { runGsc } = await import('./gsc.ts');
			return runGsc(loadConfig(String(values.config)), own);
		}
		case 'sync': {
			const { values, positionals } = parse({ dest: { type: 'string', default: 'tools/ooo' }, forbid: { type: 'string', multiple: true } });
			if (positionals.length !== 1) throw new Error('ooo sync needs exactly one target repo path');
			const { runSync } = await import('./sync.ts');
			return runSync(positionals[0], { dest: values.dest, forbid: values.forbid ?? [] });
		}
		default:
			throw new Error(`unknown command "${command}"\n\n${USAGE}`);
	}
}

try {
	process.exitCode = await main(process.argv.slice(2));
} catch (error) {
	console.error(`ooo: ${(error as Error).message}`);
	process.exitCode = 2;
}
