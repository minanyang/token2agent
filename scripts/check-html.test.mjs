import test from 'node:test';
import assert from 'node:assert/strict';
import { fullNameIssues, jsonLdIssues, titleBody, titleWidth } from './check-html.mjs';

const person = { '@type': 'Person', '@id': 'https://token2agent.com/about/#person', name: 'Mian Yang', url: 'https://token2agent.com/about/' };
const block = (graph) => JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });

test('a reference resolves when another page declares the entity in full', () => {
	const pages = new Map([
		['/stages/s09-rag/', [block([{ '@type': 'LearningResource', name: 'S9', author: person }])]],
		['/about/', [block([{ '@type': 'ProfilePage', mainEntity: { ...person, sameAs: ['https://github.com/minanyang'] } }])]],
	]);
	assert.deepEqual(jsonLdIssues(pages), []);
});

test('a reference nobody declares, and a block that does not parse, are problems', () => {
	const pages = new Map([['/stages/s09-rag/', [block([{ '@type': 'LearningResource', author: person }]), '{"@graph": [']]]);
	const issues = jsonLdIssues(pages);
	assert.equal(issues.length, 2);
	assert.match(issues[0], /does not parse/);
	assert.match(issues[1], /about\/#person is referenced but declared on no page/);
});

test('CJK characters count double in a title', () => {
	assert.equal(titleWidth('RAG 教學'), 8);
	assert.equal(titleWidth('（S6）｜Token2Agent'), 2 + 2 + 2 + 2 + 11);
});

test('the title width leaves out the site name in every form the site uses', () => {
	assert.equal(titleBody('RAG 教學（S9）｜Token2Agent'), 'RAG 教學（S9）');
	assert.equal(titleBody('RAG Tutorial (S9) | Token2Agent'), 'RAG Tutorial (S9)');
	assert.equal(titleBody('404 | Token2Agent：AI/LLM 學習路線'), '404');
	assert.equal(titleBody('關於 Token2Agent：作者與內容怎麼做出來｜Token2Agent'), '關於 Token2Agent：作者與內容怎麼做出來');
});

test('a built file with the full name is a problem, in text or binary contents', () => {
	const files = new Map([
		['dist/about/index.html', '<a href="/about/">Mian Yang</a>'],
		['dist/en/about.md', 'Maintained by Min-An Yang.'],
		['dist/og/card.png', Buffer.from('\x89PNG Min-An')],
	]);
	assert.deepEqual(fullNameIssues(files), ['dist/en/about.md: contains "Min-An"', 'dist/og/card.png: contains "Min-An"']);
});
