import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, test } from 'node:test';
import ts from 'typescript';

const REPOSITORY = new URL('../../../', import.meta.url);
const TEST_ROOT = 'extractors/typescript/test/';
const PLAIN_KINDS = ['計算細節', '格式契約', '結構防線'];

interface FoundTest {
  groups: string[];
  title: string;
}

function readText(path: string): string {
  return readFileSync(new URL(path, REPOSITORY), 'utf8');
}

const features = new Map((JSON.parse(readText('docs/test-specs/features.json')) as { name: string; folder: string }[]).map(({ name, folder }) => [name, folder]));
const pendingPaths = new Set(readText('docs/test-specs/pending.txt').split('\n').filter(Boolean));

function readTitle(call: ts.CallExpression): string {
  const title = call.arguments[0];

  if (title === undefined) return '';
  if (ts.isStringLiteralLike(title)) return title.text;

  return ts.isTemplateExpression(title) ? [title.head.text, ...title.templateSpans.map((span) => span.literal.text)].join('*') : '';
}

function collectTests(node: ts.Node, groups: string[] = []): FoundTest[] {
  const callee = ts.isCallExpression(node) ? node.expression.getText() : '';
  const isGroup = ts.isCallExpression(node) && callee === 'describe';
  const own = ts.isCallExpression(node) && (callee === 'test' || callee === 'it') ? [{ groups, title: readTitle(node) }] : [];
  const innerGroups = isGroup ? [...groups, readTitle(node)] : groups;

  return [...own, ...node.getChildren().flatMap((child) => collectTests(child, innerGroups))];
}

function isChineseSentence(text: string): boolean {
  return /[\u4e00-\u9fff]/.test(text) && !text.endsWith('。');
}

function findProblem(path: string, { groups, title }: FoundTest): string | undefined {
  const [outer = '', inner = ''] = groups;

  if (outer.startsWith('不是規則：')) return PLAIN_KINDS.includes(outer.replace('不是規則：', '')) ? undefined : `不認得的類別：${outer}`;
  if (groups.length !== 2 || !outer.startsWith('功能：') || !inner.startsWith('規則：')) return `要放在「功能：」裡的「規則：」底下：${title}`;

  const folder = features.get(outer.replace('功能：', ''));

  if (folder === undefined) return `不在 docs/test-specs/features.json：${outer}`;
  if (!path.startsWith(`${TEST_ROOT}specs/${folder}`)) return `${outer} 的測試要放在 specs/${folder}.test.ts`;

  return isChineseSentence(inner.replace('規則：', '')) && isChineseSentence(title) ? undefined : `要寫成中文，句尾不加句號：${inner}／${title}`;
}

function listProblems(path: string, text: string): string[] {
  return collectTests(ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true)).map((found) => findProblem(path, found)).filter((problem) => problem !== undefined);
}

const testPaths = readdirSync(new URL(TEST_ROOT, REPOSITORY), { recursive: true, encoding: 'utf8' }).filter((path) => path.endsWith('.test.ts')).map((path) => `${TEST_ROOT}${path.replaceAll('\\', '/')}`);
const PAGES_SPEC = `${TEST_ROOT}specs/pages.test.ts`;

describe('不是規則：結構防線', () => {
  test('每個測試都寫明功能、規則和例子，或標明不是規則', () => {
    const problems = testPaths.filter((path) => !pendingPaths.has(path)).flatMap((path) => listProblems(path, readText(path)).map((problem) => `${path}：${problem}`));

    assert.ok(testPaths.length > 0);
    assert.deepEqual(problems, []);
  });

  test('改寫好的檔案要從暫時名單拿掉', () => {
    assert.deepEqual(testPaths.filter((path) => pendingPaths.has(path) && listProblems(path, readText(path)).length === 0), []);
  });

  test('寫法不對的都抓得到，寫對的不擋', () => {
    const wrap = (feature: string, rule: string, example: string): string => `describe('${feature}', () => { describe('${rule}', () => { test('${example}', () => {}); }); });`;
    const rejected = ["test('列出頁面', () => {});", wrap('功能：找東西', '規則：列得出來', '列出頁面'), wrap('功能：找出頁面', '規則：listed', '列出頁面'), wrap('功能：找出頁面', '規則：列得出來', 'lists pages'), "describe('不是規則：其他', () => { test('加總', () => {}); });"];

    assert.deepEqual(rejected.map((text) => listProblems(PAGES_SPEC, text).length), [1, 1, 1, 1, 1]);
    assert.deepEqual(listProblems(PAGES_SPEC, wrap('功能：找出頁面', '規則：列得出來', '列出頁面')), []);
    assert.equal(listProblems(`${TEST_ROOT}routes.test.ts`, wrap('功能：找出頁面', '規則：列得出來', '列出頁面')).length, 1);
  });
});
