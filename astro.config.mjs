// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import sitemap from '@astrojs/sitemap';
import { execSync } from 'node:child_process';
import { toSimplified } from './src/zh-cn.mjs';
import { modifiedForUrl } from './src/git-dates.ts';
import { asideNotesIntegration } from './src/aside-notes.mjs';

// "Last updated" dates come from git history. Workers Builds checks out a shallow clone, which would stamp every page
// with the newest commit's date, so fetch the full history first; if that fails, show no dates rather than wrong ones.
const fullGitHistory = (() => {
	const git = (args) => execSync(`git ${args}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
	try {
		if (git('rev-parse --is-shallow-repository') === 'true') git('fetch --unshallow --quiet');
		return git('rev-parse --is-shallow-repository') === 'false';
	} catch {
		return false;
	}
})();

const stage = (n, slug) => ({ slug: `stages/s${String(n).padStart(2, '0')}-${slug}` });

// https://astro.build/config
export default defineConfig({
	site: 'https://token2agent.com',
	integrations: [
		// Replaces the sitemap Starlight adds itself (same i18n config) to add <lastmod>: the page's "last updated" date,
		// and none when the page has no date, never the build time.
		sitemap({
			i18n: { defaultLocale: 'root', locales: { root: 'zh-TW', 'zh-cn': 'zh-CN', en: 'en' } },
			serialize: (item) => {
				const modified = fullGitHistory && modifiedForUrl(item.url);
				return modified ? { ...item, lastmod: modified.toISOString() } : item;
			},
		}),
		starlight({
			title: {
				'zh-TW': 'Token2Agent：AI/LLM 學習路線',
				'zh-CN': toSimplified('Token2Agent：AI/LLM 學習路線'),
				en: 'Token2Agent: The AI/LLM Roadmap',
			},
			description: '學會做出能上線的 AI 應用與 agent：從 LLM API、RAG、MCP 工具到評估與安全，每個概念都用實際例子講清楚。免費，不需要背景知識。',
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/minanyang/token2agent' }],
			head: [
				{ tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' } },
				// Google's favicon formats don't include SVG; this PNG is the one search results can use.
				{ tag: 'link', attrs: { rel: 'icon', type: 'image/png', sizes: '180x180', href: '/apple-touch-icon.png' } },
				{ tag: 'meta', attrs: { name: 'robots', content: 'max-image-preview:large' } },
				{ tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
				{ tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
			],
			// Self-hosted: a render-blocking Google Fonts stylesheet stalls first paint where Google is unreachable (mainland China).
			customCss: [
				'@fontsource/jetbrains-mono/400.css',
				'@fontsource/jetbrains-mono/500.css',
				'@fontsource/jetbrains-mono/700.css',
				'./src/styles/custom.css',
			],
			lastUpdated: fullGitHistory,
			// x-default → English, hreflang="zh" → zh-TW (see the file).
			routeMiddleware: './src/routeData.ts',
			components: {
				// Adds the 淺顯 / 深入 reading-depth toggle next to the theme picker.
				ThemeSelect: './src/components/ThemeSelect.astro',
				Footer: './src/components/Footer.astro',
				// Remembers an explicit language choice for the redirect in worker/index.ts.
				LanguageSelect: './src/components/LanguageSelect.astro',
				SiteTitle: './src/components/SiteTitle.astro',
				Head: './src/components/Head.astro',
				// Home hero: title and tagline as tokens, next to an agent run log.
				Hero: './src/components/Hero.astro',
				// Stage pages: step line and progress strip above the title.
				PageTitle: './src/components/PageTitle.astro',
				// "Last updated" in Taiwan time, like the dates under the title (src/git-dates.ts).
				LastUpdated: './src/components/LastUpdated.astro',
			},
			defaultLocale: 'root',
			locales: {
				// zh-TW is the root locale (no URL prefix). Untranslated English pages fall back to zh-TW.
				root: { label: '繁體中文', lang: 'zh-TW' },
				// Generated from zh-TW by scripts/zh-cn.mjs.
				'zh-cn': { label: '简体中文', lang: 'zh-CN' },
				en: { label: 'English', lang: 'en' },
			},
			// Simplified sidebar labels are converted from the zh-TW ones (see the end of this array).
			sidebar: [
				{
					label: '從這裡開始',
					translations: { en: 'Start here' },
					items: [
						stage(0, 'big-picture'),
						{ slug: 'guide/how-to-use' },
						{ slug: 'guide/app-first' },
						{ slug: 'guide/math-refresher' },
					],
				},
				{
					label: 'Part I 模型原理',
					translations: { en: 'Part I Models' },
					items: [
						stage(1, 'neural-networks'),
						stage(2, 'transformer'),
						stage(3, 'pretraining'),
						stage(4, 'post-training'),
						stage(5, 'inference'),
					],
				},
				{
					label: 'Part II 應用基礎',
					translations: { en: 'Part II Applications' },
					items: [stage(6, 'llm-api'), stage(7, 'prompting'), stage(8, 'evals')],
				},
				{
					label: 'Part III 知識與工具',
					translations: { en: 'Part III Knowledge & Tools' },
					items: [stage(9, 'rag'), stage(10, 'tools-mcp'), stage(11, 'context-engineering')],
				},
				{
					label: 'Part IV Agent 系統',
					translations: { en: 'Part IV Agents' },
					items: [
						stage(12, 'agent-harness'),
						stage(13, 'memory'),
						stage(14, 'agent-evals'),
						stage(15, 'multi-agent'),
					],
				},
				{
					label: 'Part V 產品上線',
					translations: { en: 'Part V Production' },
					items: [stage(16, 'security'), stage(17, 'ai-ux'), stage(18, 'deployment')],
				},
				{ label: 'Part VI 綜合實戰', translations: { en: 'Part VI Capstone' }, items: [stage(19, 'capstone')] },
				{
					label: '實作專案',
					translations: { en: 'Hands-on projects' },
					items: [{ slug: 'projects/model-thread' }, { slug: 'projects/system-thread' }],
				},
				{ label: '社群', translations: { en: 'Community' }, items: [{ slug: 'showcase' }] },
				{
					label: '參考',
					translations: { en: 'Reference' },
					items: [
						{ slug: 'reference/sources' },
						{ slug: 'reference/glossary' },
						{ slug: 'reference/concepts' },
						{ slug: 'about' },
					],
				},
			].map((group) => ({ ...group, translations: { ...group.translations, 'zh-CN': toSimplified(group.label) } })),
		}),
		// After Starlight, so its asides plugin is registered first.
		asideNotesIntegration(),
	],
});
