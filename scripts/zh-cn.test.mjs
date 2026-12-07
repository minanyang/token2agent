import test from 'node:test';
import assert from 'node:assert/strict';
import { convert, overrides } from './zh-cn.mjs';
import { toSimplified } from '../src/zh-cn.mjs';

const page = (body) => `---\ntitle: 測試\n---\n\n${body}\n`;

test('links move under /zh-cn/ and anchors follow the converted heading, not the converted anchor text', () => {
	const target = page('### ○ 圖片、語音能直接接進應用嗎？');
	const anchors = new Map([['/stages/s07-prompting/', new Map([['-圖片語音能直接接進應用嗎', '-图片语音能直接接进应用吗']])]]);
	const out = convert(page('看[這裡](/stages/s07-prompting/#-圖片語音能直接接進應用嗎)。'), 'stages/s09-rag.md', anchors);
	assert.match(out, /\(\/zh-cn\/stages\/s07-prompting\/#-图片语音能直接接进应用吗\)/);
	assert.match(convert(target, 'stages/s07-prompting.md', anchors), /### ○ 图片、语音能直接接进应用吗？/);
});

test('external URLs, MDX imports and the generated-file marker', () => {
	const out = convert(page("import X from '../components/X.astro';\n\n[來源](https://example.com/a/)"), 'showcase.mdx', new Map());
	assert.match(out, /\(https:\/\/example\.com\/a\/\)/);
	assert.match(out, /from '\.\.\/\.\.\/components\/X\.astro'/);
	assert.match(out, /^---\n# Generated from src\/content\/docs\/showcase\.mdx/);
});

test('every generated page differs from its source only in Chinese text, link prefixes and import paths', async () => {
	const { readFileSync, readdirSync, statSync } = await import('node:fs');
	const { join, relative } = await import('node:path');
	const docs = 'src/content/docs';
	const walk = (dir) => readdirSync(dir).flatMap((n) => {
		const p = join(dir, n);
		return statSync(p).isDirectory() ? (['en', 'zh-cn'].includes(n) && dir === docs ? [] : walk(p)) : /\.mdx?$/.test(n) ? [p] : [];
	});
	// Code, URLs, numbers and Latin text must survive conversion byte for byte once Chinese characters are removed.
	const skeleton = (text) => text.replace(/[㐀-鿿豈-﫿]/g, '');
	for (const path of walk(docs)) {
		const file = relative(docs, path);
		const generated = readFileSync(join(docs, 'zh-cn', file), 'utf8')
			.replace(/^# Generated from .*\n/m, '')
			.replaceAll('/zh-cn/', '/')
			.replace(/^(import .+ from ['"])\.\.\/\.\.\//gm, '$1../')
		const restored = (overrides[file] ?? []).reduce((text, [from, to]) => text.replace(to, from), generated);
		assert.equal(skeleton(restored), skeleton(readFileSync(path, 'utf8')), file);
	}
});

test('Taiwan phrases OpenCC gets wrong for this site convert to the mainland term', () => {
	const cases = {
		// Wrong field-specific mappings
		'兩個向量的內積': '两个向量的内积',
		'評估指標': '评估指标',
		'改寫查詢': '改写查询',
		'序列長度': '序列长度',
		'核心概念': '核心概念',
		'作業系統核心': '操作系统内核',
		'離線學習': '离线学习',
		'回 529（過載）': '回 529（过载）',
		'加 L2 正規化': '加 L2 正则化',
		'OpenAI 相容介面': 'OpenAI 兼容接口',
		'聊天介面': '聊天界面',
		'叢集分析': '聚类分析',
		// Phrases read across a word boundary
		'加了更多工具': '加了更多工具',
		'在路線上': '在路线上',
		'不寫進程式碼': '不写进代码',
		'投影片與影片': '幻灯片与视频',
		'某個資料來源': '某个数据源',
		'使用者通訊錄': '用户通讯录',
		// Proper names keep their official wording
		'《個人資料保護法》': '《个人资料保护法》',
		'台灣《人工智慧基本法》': '台湾《人工智慧基本法》',
		'數位發展部': '数位发展部',
	};
	for (const [tw, cn] of Object.entries(cases)) assert.equal(toSimplified(tw), cn, tw);
});
