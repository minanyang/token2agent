// Generates the Simplified Chinese edition (src/content/docs/zh-cn/) from the zh-TW source pages with OpenCC.
// The output is committed; never edit it by hand. Change the zh-TW page, then run `pnpm zh-cn`.
// Usage: node scripts/zh-cn.mjs [--check]   (--check fails when the committed output is out of date)
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import GithubSlugger from 'github-slugger';
import { toSimplified } from '../src/zh-cn.mjs';

const docs = 'src/content/docs';
const out = join(docs, 'zh-cn');
const sections = 'stages|guide|projects|reference|showcase';

// Sentences about the site's own script, which conversion alone would turn into false statements.
// Each `from` is matched against the converted text and must exist, so a source edit cannot silently skip it.
export const overrides = {
	'index.mdx': [['免费繁体中文 AI/LLM 学习路线', '免费简体中文 AI/LLM 学习路线']],
	'stages/s06-llm-api.md': [
		['「服务器」「用户」这类大陆用语不会变成「服务器」「用户」', '「服务器」「用户」这类大陆用语不会变成台湾用语「伺服器」「使用者」'],
		['台湾法规写的「雇主」会被改成「雇主」', '台湾法规写的「雇主」会被改成「僱主」'],
	],
	'reference/glossary.md': [
		['以及繁体中文的写法约定', '以及本路线的写法约定'],
		['正文使用繁体中文，', '原文使用繁体中文，简体版由 OpenCC 自动转换；本页只转换字形，保留台湾用语以便对照；'],
	],
};

// Heading ids are slugs of the heading text (github-slugger, as Astro does). A link's #anchor cannot be converted on
// its own: without the heading's punctuation OpenCC can read a different phrase (圖片、語音 → 图片、语音, but
// 圖片語音 → 图词组音). So each anchor is mapped from the zh-TW heading's slug to the converted heading's slug.
const headingSlugs = (text) => {
	const slugger = new GithubSlugger();
	let fence = false;
	const slugs = [];
	for (const line of text.split('\n')) {
		if (/^(```|~~~)/.test(line)) fence = !fence;
		else if (!fence && /^#{1,6}\s/.test(line))
			slugs.push(slugger.slug(line.replace(/^#+\s+/, '').replace(/`([^`]*)`/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*+/g, '').trim()));
	}
	return slugs;
};

/** zh-TW heading slug → converted heading slug, for one page. */
const anchorMap = (source, file) => {
	const from = headingSlugs(source);
	const to = headingSlugs(toSimplified(source, options(file)));
	if (from.length !== to.length) throw new Error('zh-cn: conversion changed the number of headings');
	return new Map(from.map((slug, i) => [slug, to[i]]));
};

// src/content/docs/stages/s07-prompting.md → /stages/s07-prompting/; index.mdx → /
const route = (file) => `/${file.replace(/\.mdx?$/, '').replace(/(^|\/)index$/, '')}/`.replace(/\/+/g, '/');

// The glossary is about Taiwan wording itself ("use 資料, not 數據"), so it converts characters only.
const options = (file) => ({ phrases: file !== 'reference/glossary.md' });

const walk = (dir) =>
	readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return path === join(docs, 'en') || path === out ? [] : walk(path);
		return /\.mdx?$/.test(name) ? [path] : [];
	});

/**
 * The /zh-cn/ version of one zh-TW page.
 * @param {Map<string, Map<string, string>>} anchors page route → anchorMap(), for every zh-TW page
 */
export function convert(source, file, anchors) {
	// Internal #anchors become ASCII placeholders that OpenCC leaves alone, and are filled in after conversion.
	const links = [];
	const marked = source.replace(
		new RegExp(`(\\]\\(|href="|link: '?)((?:/(?:${sections})/[^)#"'\\s]*)?)#([^)"'\\s]+)`, 'g'),
		(_, lead, path, slug) => `${lead}${path}#@@${links.push({ page: path || route(file), slug }) - 1}@@`,
	);
	let text = toSimplified(marked, options(file))
		// Internal page links move under /zh-cn/: Markdown links, href attributes and frontmatter `link:` values.
		.replace(new RegExp(`(\\]\\(|href="|link: )/(?=(?:${sections})/)`, 'g'), '$1/zh-cn/')
		// MDX imports are one directory deeper.
		.replace(/^(import .+ from ['"])\.\.\//gm, '$1../../')
		.replace(/^---\n/, `---\n# Generated from src/content/docs/${file} by scripts/zh-cn.mjs. Do not edit.\n`)
		.replace(/@@(\d+)@@/g, (_, i) => {
			const { page, slug } = links[i];
			return anchors.get(page)?.get(slug) ?? toSimplified(slug);
		});
	for (const [from, to] of overrides[file] ?? []) {
		if (!text.includes(from)) throw new Error(`zh-cn override not found in ${file}: ${from}`);
		text = text.replace(from, to);
	}
	return text;
}

export function main(args = process.argv.slice(2)) {
	const check = args.includes('--check');
	const sources = new Map(walk(docs).map((path) => [relative(docs, path), readFileSync(path, 'utf8')]));
	const anchors = new Map([...sources].map(([file, source]) => [route(file), anchorMap(source, file)]));
	const expected = new Map([...sources].map(([file, source]) => [file, convert(source, file, anchors)]));
	const existing = existsSync(out) ? walk(out).map((path) => relative(out, path)) : [];
	const stale = [...expected].filter(([file, text]) => !existsSync(join(out, file)) || readFileSync(join(out, file), 'utf8') !== text).map(([f]) => f);
	const orphans = existing.filter((file) => !expected.has(file));

	if (check) {
		for (const file of [...stale, ...orphans]) console.log(`out of date: ${join(out, file)}`);
		console.log(`${stale.length + orphans.length} zh-cn page(s) out of date; run pnpm zh-cn`);
		process.exitCode = stale.length + orphans.length ? 1 : 0;
		return;
	}
	for (const file of stale) {
		mkdirSync(dirname(join(out, file)), { recursive: true });
		writeFileSync(join(out, file), expected.get(file));
	}
	for (const file of orphans) rmSync(join(out, file));
	console.log(`zh-cn: ${stale.length} written, ${orphans.length} removed, ${expected.size} total`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
