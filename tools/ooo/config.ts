// vendored from ooo v0.6.0 — do not edit here
// ooo.config.json: read once and validated here, so the commands can trust its types.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export type GscTarget = { topic: string; language: string; page: string; keywords: string[] };

export type Config = {
	origin: string;
	locales: string[];
	keyPages: string[];
	articlePattern: RegExp | undefined;
	siteNameSuffix: RegExp | undefined;
	forbiddenStrings: string[];
	indexNowKey: string | undefined;
	titleWidthLimit: number;
	requireMaxImagePreview: boolean;
	noindexAllowed: RegExp[];
	jsonLd: { visibleKeys: string[]; sharedIds: string[] | undefined; singleBlock: boolean };
	smoke: {
		tries: number;
		delaySeconds: number;
		slashRedirectStatus: number[];
		slashlessPath: string | undefined;
		doubleSlashRedirect: boolean;
		contentMarker: string | undefined;
		robotsAllowedDisallow: string[];
		latestArticles: number;
	};
	gsc: { property: string; targets: GscTarget[] };
	traffic: { audience: string[]; homePaths: string[]; pathGroups: [string, RegExp][] };
	/** The directory of the config file: per-site data such as the traffic store lives under it by default. */
	dir: string;
};

type Json = Record<string, unknown>;

class Reader {
	errors: string[] = [];
	readonly path: string;
	constructor(path: string) {
		this.path = path;
	}

	object(value: unknown, where: string, keys: string[]): Json {
		if (!value || typeof value !== 'object' || Array.isArray(value)) {
			this.errors.push(`${where}: expected an object`);
			return {};
		}
		for (const key of Object.keys(value)) if (!keys.includes(key)) this.errors.push(`${where}.${key}: unknown key`);
		return value as Json;
	}

	string(o: Json, key: string, where: string, fallback?: string): string | undefined {
		const value = o[key];
		if (value === undefined) return fallback;
		if (typeof value === 'string' && value) return value;
		this.errors.push(`${where}.${key}: expected a non-empty string`);
		return fallback;
	}

	strings(o: Json, key: string, where: string): string[] {
		const value = o[key];
		if (value === undefined) return [];
		if (Array.isArray(value) && value.every((v) => typeof v === 'string' && v)) return value as string[];
		this.errors.push(`${where}.${key}: expected an array of non-empty strings`);
		return [];
	}

	number(o: Json, key: string, where: string, fallback: number, min = 0): number {
		const value = o[key];
		if (value === undefined) return fallback;
		if (typeof value === 'number' && Number.isFinite(value) && value >= min) return value;
		this.errors.push(`${where}.${key}: expected a number >= ${min}`);
		return fallback;
	}

	boolean(o: Json, key: string, where: string, fallback: boolean): boolean {
		const value = o[key];
		if (value === undefined) return fallback;
		if (typeof value === 'boolean') return value;
		this.errors.push(`${where}.${key}: expected true or false`);
		return fallback;
	}

	regex(source: string | undefined, where: string): RegExp | undefined {
		if (source === undefined) return undefined;
		try {
			return new RegExp(source, 'u');
		} catch (error) {
			this.errors.push(`${where}: invalid regular expression (${(error as Error).message})`);
			return undefined;
		}
	}

	fail(): never {
		throw new Error(`${this.path} is invalid:\n  ${this.errors.join('\n  ')}`);
	}
}

/** Validate a parsed config. Throws one error listing every problem. */
export function parseConfig(raw: unknown, path = 'ooo.config.json'): Config {
	const r = new Reader(path);
	const top = r.object(raw, 'config', [
		'$schema', 'origin', 'locales', 'keyPages', 'articlePattern', 'siteNameSuffix', 'forbiddenStrings', 'indexNowKey',
		'titleWidthLimit', 'requireMaxImagePreview', 'noindexAllowed', 'jsonLd', 'smoke', 'gsc', 'traffic',
	]);
	const origin = r.string(top, 'origin', 'config');
	let parsedOrigin = '';
	if (origin === undefined) r.errors.push('config.origin: required');
	else {
		try {
			const url = new URL(origin);
			if (!/^https?:$/.test(url.protocol) || url.origin !== origin.replace(/\/$/, '')) throw new Error('not an origin');
			parsedOrigin = url.origin;
		} catch {
			r.errors.push('config.origin: expected an origin such as https://example.com (no path)');
		}
	}
	const keyPages = r.strings(top, 'keyPages', 'config');
	for (const page of keyPages) if (!page.startsWith('/')) r.errors.push(`config.keyPages: "${page}" must start with /`);
	const indexNowKey = r.string(top, 'indexNowKey', 'config');
	if (indexNowKey && !/^[a-zA-Z0-9-]{8,128}$/.test(indexNowKey))
		r.errors.push('config.indexNowKey: 8 to 128 characters of a-z, A-Z, 0-9 and -');

	const jsonLd = r.object(top.jsonLd ?? {}, 'config.jsonLd', ['visibleKeys', 'sharedIds', 'singleBlock']);
	const smoke = r.object(top.smoke ?? {}, 'config.smoke', [
		'tries', 'delaySeconds', 'slashRedirectStatus', 'slashlessPath', 'doubleSlashRedirect', 'contentMarker', 'robotsAllowedDisallow', 'latestArticles',
	]);
	const slashRedirectStatus = smoke.slashRedirectStatus ?? [308];
	if (!Array.isArray(slashRedirectStatus) || !slashRedirectStatus.every((s) => [301, 302, 307, 308].includes(s)))
		r.errors.push('config.smoke.slashRedirectStatus: expected an array of 301, 302, 307 or 308');
	const slashlessPath = r.string(smoke, 'slashlessPath', 'config.smoke');
	if (slashlessPath && (!slashlessPath.startsWith('/') || slashlessPath.endsWith('/')))
		r.errors.push('config.smoke.slashlessPath: a path that starts with / and does not end with /');

	const gsc = r.object(top.gsc ?? {}, 'config.gsc', ['property', 'targets']);
	const targets = Array.isArray(gsc.targets ?? []) ? ((gsc.targets ?? []) as unknown[]) : [];
	if (!Array.isArray(gsc.targets ?? [])) r.errors.push('config.gsc.targets: expected an array');
	const parsedTargets = targets.map((t, i) => {
		const where = `config.gsc.targets[${i}]`;
		const o = r.object(t, where, ['topic', 'language', 'page', 'keywords']);
		const page = r.string(o, 'page', where, '/')!;
		if (!page.startsWith('/')) r.errors.push(`${where}.page: must start with /`);
		for (const key of ['topic', 'language', 'page', 'keywords']) if (o[key] === undefined) r.errors.push(`${where}.${key}: required`);
		return { topic: r.string(o, 'topic', where, '')!, language: r.string(o, 'language', where, '')!, page, keywords: r.strings(o, 'keywords', where) };
	});

	const traffic = r.object(top.traffic ?? {}, 'config.traffic', ['audience', 'homePaths', 'pathGroups']);
	const homePaths = r.strings(traffic, 'homePaths', 'config.traffic');
	for (const path of homePaths) if (!path.startsWith('/')) r.errors.push(`config.traffic.homePaths: "${path}" must start with /`);
	const groups = r.object(traffic.pathGroups ?? {}, 'config.traffic.pathGroups', Object.keys(traffic.pathGroups ?? {}));
	const pathGroups = Object.keys(groups).map((name): [string, RegExp] =>
		[name, r.regex(r.string(groups, name, 'config.traffic.pathGroups'), `config.traffic.pathGroups.${name}`) ?? /$^/]);

	const config: Config = {
		dir: dirname(resolve(path)),
		origin: parsedOrigin,
		locales: r.strings(top, 'locales', 'config'),
		keyPages: keyPages.length ? keyPages : ['/'],
		articlePattern: r.regex(r.string(top, 'articlePattern', 'config'), 'config.articlePattern'),
		siteNameSuffix: r.regex(r.string(top, 'siteNameSuffix', 'config'), 'config.siteNameSuffix'),
		forbiddenStrings: r.strings(top, 'forbiddenStrings', 'config'),
		indexNowKey,
		titleWidthLimit: r.number(top, 'titleWidthLimit', 'config', 60, 1),
		requireMaxImagePreview: r.boolean(top, 'requireMaxImagePreview', 'config', true),
		noindexAllowed: r.strings(top, 'noindexAllowed', 'config').map((s, i) => r.regex(s, `config.noindexAllowed[${i}]`) ?? /$^/),
		jsonLd: {
			visibleKeys: jsonLd.visibleKeys === undefined ? ['name', 'headline'] : r.strings(jsonLd, 'visibleKeys', 'config.jsonLd'),
			sharedIds: jsonLd.sharedIds === undefined ? undefined : r.strings(jsonLd, 'sharedIds', 'config.jsonLd'),
			singleBlock: r.boolean(jsonLd, 'singleBlock', 'config.jsonLd', false),
		},
		smoke: {
			tries: r.number(smoke, 'tries', 'config.smoke', 4, 1),
			delaySeconds: r.number(smoke, 'delaySeconds', 'config.smoke', 15),
			slashRedirectStatus: slashRedirectStatus as number[],
			slashlessPath,
			doubleSlashRedirect: r.boolean(smoke, 'doubleSlashRedirect', 'config.smoke', false),
			contentMarker: r.string(smoke, 'contentMarker', 'config.smoke'),
			robotsAllowedDisallow: r.strings(smoke, 'robotsAllowedDisallow', 'config.smoke'),
			latestArticles: r.number(smoke, 'latestArticles', 'config.smoke', 0),
		},
		gsc: { property: r.string(gsc, 'property', 'config.gsc', `sc-domain:${parsedOrigin.replace(/^https?:\/\//, '')}`)!, targets: parsedTargets },
		traffic: { audience: r.strings(traffic, 'audience', 'config.traffic'), homePaths: homePaths.length ? homePaths : ['/'], pathGroups },
	};
	if (r.errors.length) r.fail();
	return config;
}

export function loadConfig(path = 'ooo.config.json'): Config {
	let raw: unknown;
	try {
		raw = JSON.parse(readFileSync(path, 'utf8'));
	} catch (error) {
		throw new Error(`Cannot read ${path}: ${(error as Error).message}`);
	}
	return parseConfig(raw, path);
}

export type Env = Record<string, string | undefined>;

/** OOO_FORBIDDEN: extra forbidden strings kept out of committed files, comma-separated. Never logged. */
export function envForbidden(env: Env = process.env): string[] {
	return [...new Set((env.OOO_FORBIDDEN ?? '').split(',').map((s) => s.trim()).filter(Boolean))];
}
