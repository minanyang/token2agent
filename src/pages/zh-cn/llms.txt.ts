// /zh-cn/llms.txt: the Simplified Chinese edition (see src/llms.ts).
import type { APIRoute } from 'astro';
import { llmsTxt } from '../../llms';

export const GET: APIRoute = () => llmsTxt('zh-CN');
