// vendored from ooo v0.1.1 — do not edit here
// ooo sync <targetRepoPath> [--dest tools/ooo] [--forbid text ...]
// Copies this tool into a site repo, where it is committed and run as-is. Each .ts file gets a header naming the
// version; the copy is checked for identity strings (source repo name, remote, git author, home directory, the
// target's forbiddenStrings, every --forbid and OOO_FORBIDDEN) and nothing is written when one appears.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { containsString } from './check.ts';
import { envForbidden, type Env } from './config.ts';

export const SOURCE = dirname(fileURLToPath(import.meta.url));
const HEADER = /^\/\/ vendored from ooo v\S+ — do not edit here\n/;

export const version = (dir = SOURCE) => readFileSync(join(dir, 'VERSION'), 'utf8').trim();

export const header = (v: string) => `// vendored from ooo v${v} — do not edit here\n`;

function listFiles(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (name === 'node_modules' || name === '.DS_Store') return [];
		return statSync(path).isDirectory() ? listFiles(path) : [path];
	});
}

/** The files of the copy: relative path → contents, with the header on every .ts file. */
export function vendoredFiles(source = SOURCE): Map<string, string> {
	const v = version(source);
	return new Map(listFiles(source).sort().map((file) => {
		const content = readFileSync(file, 'utf8');
		const name = relative(source, file).split(sep).join('/');
		return [name, name.endsWith('.ts') ? header(v) + content.replace(HEADER, '') : content];
	}));
}

function git(dir: string, ...args: string[]): string {
	try {
		return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
	} catch {
		return '';
	}
}

/** Strings that would identify where the copy came from, found at run time so none is written down here. */
export function identityStrings(source = SOURCE): string[] {
	const found = new Set<string>();
	const add = (s: string | undefined) => s && s.trim().length >= 3 && found.add(s.trim());
	const top = git(source, 'rev-parse', '--show-toplevel');
	if (top) {
		const name = basename(top);
		add(top);
		for (const variant of [name, name.replace(/[-_]/g, ' '), name.replace(/[-_ ]/g, '-'), name.replace(/[-_ ]/g, '_')]) add(variant);
		add(git(source, 'config', 'user.name'));
		add(git(source, 'config', 'user.email'));
		for (const url of git(source, 'remote', '-v').split(/\s+/).filter((w) => /[:/]/.test(w))) {
			add(url.replace(/\.git$/, ''));
			const path = /[:/]([^:/]+)\/([^/]+?)(?:\.git)?$/.exec(url);
			if (path) {
				add(`${path[1]}/${path[2]}`);
				add(path[1]);
			}
		}
	}
	const home = homedir();
	add(home);
	add(basename(home));
	return [...found];
}

/** Lines of the copy that contain an identity string; the version header is ours and not scanned. */
export function identityIssues(files: Map<string, string>, forbidden: string[], hidden: string[] = []): string[] {
	const issues: string[] = [];
	const secret = new Set(hidden);
	for (const [name, content] of files) {
		const body = content.replace(HEADER, '');
		for (const needle of forbidden)
			if (containsString(body, needle)) issues.push(`${name}: contains ${secret.has(needle) ? 'a string from OOO_FORBIDDEN' : `"${needle}"`}`);
	}
	return issues;
}

export type SyncOptions = { dest: string; forbid: string[] };

export function runSync(target: string, options: SyncOptions, source = SOURCE, env: Env = process.env): number {
	const root = resolve(target);
	if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`${target} is not a directory`);
	const dest = resolve(root, options.dest);
	if (!dest.startsWith(root + sep)) throw new Error(`--dest ${options.dest} is outside ${target}`);
	if (existsSync(dest) && readdirSync(dest).length && !existsSync(join(dest, 'VERSION')))
		throw new Error(`${dest} exists and is not a vendored copy (no VERSION file); refusing to overwrite it`);

	const files = vendoredFiles(source);
	const configPath = join(root, 'ooo.config.json');
	const siteForbidden = existsSync(configPath) ? (JSON.parse(readFileSync(configPath, 'utf8')).forbiddenStrings ?? []) : [];
	const hidden = envForbidden(env);
	if (hidden.length) console.log(`ooo sync: ${hidden.length} identity string(s) from OOO_FORBIDDEN`);
	const forbidden = [...new Set([...identityStrings(source), ...siteForbidden, ...options.forbid, ...hidden])];
	const issues = identityIssues(files, forbidden, hidden);
	if (issues.length) {
		for (const issue of issues) console.log(`error: ${issue}`);
		console.log(`ooo sync: ${issues.length} identity string(s) in the copy; nothing written`);
		return 1;
	}

	if (existsSync(dest)) for (const old of listFiles(dest)) if (!files.has(relative(dest, old).split(sep).join('/'))) rmSync(old);
	for (const [name, content] of files) {
		mkdirSync(dirname(join(dest, name)), { recursive: true });
		writeFileSync(join(dest, name), content);
	}
	console.log(`ooo sync: ooo v${version(source)} → ${relative(root, dest) || '.'} (${files.size} files, ${forbidden.length} identity strings checked)`);
	return 0;
}
