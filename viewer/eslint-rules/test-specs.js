import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const REPOSITORY = resolve(import.meta.dirname, '../..');
const PLAIN_KINDS = ['計算細節', '格式契約', '結構防線'];
const MODIFIERS = ['each', 'skip', 'only', 'fixme', 'fails'];

const readText = (path) => readFileSync(resolve(REPOSITORY, path), 'utf8');
const features = new Map(JSON.parse(readText('docs/test-specs/features.json')).map(({ name, folder }) => [name, folder]));
const pendingPaths = new Set(readText('docs/test-specs/pending.txt').split('\n').filter(Boolean));
const featuresByRule = new Map();

function readCallName(callee) {
  if (callee.type === 'Identifier') return callee.name;
  if (callee.type === 'CallExpression') return readCallName(callee.callee);
  if (callee.type !== 'MemberExpression') return '';

  const owner = readCallName(callee.object);
  const member = callee.property.name ?? '';

  if (member === 'describe') return 'describe';
  if (owner === 'describe') return 'describe';

  return MODIFIERS.includes(member) ? owner : `${owner}.${member}`;
}

function readTitle(node) {
  const title = node.arguments[0];

  if (title?.type === 'Literal' && typeof title.value === 'string') return title.value;
  if (title?.type === 'TemplateLiteral') return title.quasis.map((quasi) => quasi.value.cooked).join('*');

  return undefined;
}

const isChineseSentence = (text) => /[\u4e00-\u9fff]/.test(text) && !text.endsWith('。');

function findRuleProblem(path, [featureTitle, ruleTitle]) {
  const feature = featureTitle.replace(/^功能：/, '');
  const rule = ruleTitle.replace(/^規則：/, '');
  const folder = features.get(feature);

  if (folder === undefined) return `功能「${feature}」不在 docs/test-specs/features.json`;
  if (!path.startsWith('viewer/e2e/') && !new RegExp(`/specs/${folder}[./]`).test(path)) return `功能「${feature}」的測試放在 src/specs/${folder}.test.ts 或 src/specs/${folder}/`;
  if (!isChineseSentence(rule)) return `規則要寫成一句中文，句尾不加句號：「${rule}」`;

  const owner = featuresByRule.get(rule) ?? feature;

  featuresByRule.set(rule, owner);

  return owner === feature ? undefined : `規則「${rule}」已經屬於功能「${owner}」`;
}

function findProblem(path, groups, example) {
  const [outer = '', inner = ''] = groups;
  const plainKind = outer.startsWith('不是規則：') ? outer.replace('不是規則：', '') : undefined;

  if (plainKind !== undefined) return PLAIN_KINDS.includes(plainKind) ? undefined : `「不是規則」只有 ${PLAIN_KINDS.join('、')}，沒有「${plainKind}」`;
  if (!outer.startsWith('功能：') || !inner.startsWith('規則：')) return "測試要放在 describe('功能：…') 裡的 describe('規則：…')，或 describe('不是規則：計算細節／格式契約／結構防線')";
  if (groups.length > 2) return '規則底下直接放例子，不要再包一層 describe';
  if (example !== undefined && !isChineseSentence(example)) return `例子要寫成中文，句尾不加句號：「${example}」`;

  return findRuleProblem(path, groups);
}

function listGroupTitles(ancestors) {
  return ancestors.filter((node) => node.type === 'CallExpression' && readCallName(node.callee) === 'describe').map((node) => readTitle(node) ?? '');
}

const testSpecs = {
  meta: { type: 'problem', schema: [] },
  create(context) {
    const path = context.filename.replaceAll('\\', '/').replace(/^.*\/(viewer\/(src|e2e)\/)/, '$1');
    const problems = [];
    let testCount = 0;

    return {
      CallExpression(node) {
        const isInnerCall = node.parent.type === 'CallExpression' && node.parent.callee === node;
        const isTest = ['it', 'test'].includes(readCallName(node.callee)) && node.arguments.length > 1;

        if (isInnerCall || !isTest) return;

        testCount += 1;

        const message = findProblem(path, listGroupTitles(context.sourceCode.getAncestors(node)), readTitle(node));

        if (message !== undefined) problems.push({ node, message });
      },
      'Program:exit'(node) {
        const isPending = pendingPaths.has(path);

        if (!isPending) problems.forEach((problem) => context.report(problem));
        if (isPending && testCount > 0 && problems.length === 0) context.report({ node, message: '已經改寫好了，從 docs/test-specs/pending.txt 拿掉' });
      },
    };
  },
};

export default { rules: { 'test-specs': testSpecs } };
