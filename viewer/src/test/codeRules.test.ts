import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { readScript, sourceFiles, splitVueBlocks } from './sourceFiles';
import { PREPOSITIONS, VERBS } from './verbs';

interface NamedFunction {
  name: string;
  body: string;
}

function listNamedFunctions(code: string): NamedFunction[] {
  const source = ts.createSourceFile('file.ts', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const found: NamedFunction[] = [];
  const readBody = (node: ts.Node) => node.getText(source);
  const visit = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name && node.body) found.push({ name: node.name.text, body: readBody(node.body) });
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer
      && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) {
      found.push({ name: node.name.text, body: readBody(node.initializer.body) });
    }
    if (ts.isMethodDeclaration(node) && ts.isIdentifier(node.name) && node.body) found.push({ name: node.name.text, body: readBody(node.body) });
    ts.forEachChild(node, visit);
  };

  visit(source);

  return found;
}

const isComposable = (name: string) => /^use[A-Z]/.test(name);
const needsVerb = (name: string) => !/^[A-Z]/.test(name) && !isComposable(name);
const splitWords = (name: string) => name.split(/(?=[A-Z])/).map((word) => word.toLowerCase());
export const startsWithVerb = (name: string) => VERBS.has(splitWords(name)[0] ?? '');
export const hasPreposition = (name: string) => splitWords(name).slice(1).some((word) => PREPOSITIONS.has(word));

const REACTIVITY = /\b(ref|shallowRef|reactive|computed|watch|watchEffect|onMounted|onUnmounted|onBeforeUnmount|inject|provide|use[A-Z]\w*)\s*[(<]/;
export const usesReactivity = (body: string) => REACTIVITY.test(body);
export const hasDisableReason = (line: string) => /eslint-disable.*\s--(\s|$)/.test(line);
export const listTemplateComments = (template: string) => [...template.matchAll(/<!--([\s\S]*?)-->/g)].map((match) => (match[1] ?? '').trim());
export const listCssComments = (css: string) =>
  [...css.matchAll(/\/\*([\s\S]*?)\*\//g)].map((match) => (match[1] ?? '').trim()).filter((text) => !text.startsWith('stylelint-'));
export const listLongJsdocs = (code: string) =>
  [...code.matchAll(/\/\*\*([\s\S]*?)\*\//g)]
    .map((match) => (match[1] ?? '').split('\n').map((line) => line.trim().replace(/^\*\s?/, '').trim()).filter(Boolean))
    .filter((lines) => lines.length > 2 || lines.join('').length > 160)
    .map((lines) => lines[0] ?? '');

const listFunctionsByFile = () => sourceFiles().flatMap((file) => listNamedFunctions(readScript(file)).map((named) => ({ file: file.path, ...named })));

describe('判準本身', () => {
  it('動詞清單讀得到 xtask 的那一份', () => {
    expect(VERBS.has('find')).toBe(true);
    expect(PREPOSITIONS.has('with')).toBe(true);
  });

  it('動詞開頭：第一個字在動詞清單裡', () => {
    expect(startsWithVerb('buildView')).toBe(true);
    expect(startsWithVerb('isChanged')).toBe(true);
    expect(startsWithVerb('pageList')).toBe(false);
    expect(needsVerb('ImpactCanvas')).toBe(false);
    expect(needsVerb('useViewState')).toBe(false);
  });

  it('函式名不夾介系詞（by 可以）', () => {
    expect(hasPreposition('listPathsForPage')).toBe(true);
    expect(hasPreposition('groupNodesByRegion')).toBe(false);
  });

  it('useXxx：要用到 ref、computed、watch 或別的 useXxx', () => {
    expect(usesReactivity('{ const open = ref(false); return { open }; }')).toBe(true);
    expect(usesReactivity('{ const view = useViewState(); return view; }')).toBe(true);
    expect(usesReactivity('{ return { left: 1 }; }')).toBe(false);
  });

  it('eslint-disable 後面接 -- 理由就算違規', () => {
    expect(hasDisableReason('// eslint-disable-next-line max-params -- 外部規定的')).toBe(true);
    expect(hasDisableReason('// eslint-disable-next-line max-params')).toBe(false);
  });

  it('找得到各種寫法的函式名稱', () => {
    const names = listNamedFunctions('function loadA() {}\nconst saveB = () => 1;\nconst setC = function () {};\nconst api = { getD() { return 1; } };\nclass E { runF() {} }')
      .map((named) => named.name);

    expect(names).toEqual(['loadA', 'saveB', 'setC', 'getD', 'runF']);
  });

  it('template、CSS 註解都算違規；JSDoc 超過 2 行或 160 字算違規', () => {
    expect(listTemplateComments('<div><!-- 卡片的標題 --></div>')).toEqual(['卡片的標題']);
    expect(listCssComments('/* ---- 卡片 ---- */ .card {} /* stylelint-disable */')).toEqual(['---- 卡片 ----']);
    expect(listLongJsdocs('/** 一行 */\n/**\n * 一\n * 二\n * 三\n */')).toEqual(['一']);
  });

  it('.vue 拆得出 template、script、style', () => {
    const blocks = splitVueBlocks('<script setup lang="ts">const value = 1;</script>\n<template><div><template v-if="value">x</template></div></template>\n<style scoped>.card {}</style>');

    expect(blocks.script).toBe('const value = 1;');
    expect(blocks.template).toBe('<div><template v-if="value">x</template></div>');
    expect(blocks.style).toBe('.card {}');
  });
});

describe('原始碼：ESLint 擋不到的規則', () => {
  it('掃描範圍不是空的', () => {
    expect(sourceFiles().length).toBeGreaterThan(0);
  });

  it('畫面文字只寫在 src/lib/i18n/zh-TW/，其他檔案不寫死中文', () => {
    const hardCoded = sourceFiles()
      .filter((file) => !file.path.startsWith('src/lib/i18n/zh-TW/') && file.path !== 'src/lib/i18n/en/common.ts')
      .flatMap((file) => file.text.split('\n').map((line, index) => ({ file: file.path, line, number: index + 1 })))
      .filter((found) => /[\u4e00-\u9fff]/.test(found.line) && !found.line.trimStart().startsWith('/**') && !found.line.trimStart().startsWith('*'))
      .map((found) => `${found.file}:${found.number}`);

    expect(hardCoded).toEqual([]);
  });

  it('函式名稱動詞開頭；新的動詞加進 xtask/src/verbs.rs', () => {
    const found = listFunctionsByFile().filter((named) => needsVerb(named.name) && !startsWithVerb(named.name)).map((named) => `${named.file}: ${named.name}`);

    expect(found).toEqual([]);
  });

  it('函式名稱不夾介系詞', () => {
    const found = listFunctionsByFile().filter((named) => hasPreposition(named.name)).map((named) => `${named.file}: ${named.name}`);

    expect(found).toEqual([]);
  });

  it('useXxx 要用到 Vue reactivity', () => {
    const found = listFunctionsByFile().filter((named) => isComposable(named.name) && !usesReactivity(named.body)).map((named) => `${named.file}: ${named.name}`);

    expect(found).toEqual([]);
  });

  it('eslint-disable 後面不接理由，理由寫在 commit', () => {
    const found = sourceFiles().flatMap((file) => file.text.split('\n').flatMap((line, index) => (hasDisableReason(line) ? [`${file.path}: ${index + 1}`] : [])));

    expect(found).toEqual([]);
  });

  it('template、CSS 不寫註解，JSDoc 最多 2 行、160 字', () => {
    const found = sourceFiles().flatMap((file) => {
      const blocks = file.path.endsWith('.vue') ? splitVueBlocks(file.text) : { template: '', script: readScript(file), style: file.path.endsWith('.css') ? file.text : '' };

      return [
        ...listTemplateComments(blocks.template).map((text) => `${file.path}: template <!-- ${text.slice(0, 20)}`),
        ...listCssComments(blocks.style).map((text) => `${file.path}: css /* ${text.slice(0, 20)}`),
        ...listLongJsdocs(blocks.script).map((text) => `${file.path}: JSDoc ${text.slice(0, 20)}`),
      ];
    });

    expect(found).toEqual([]);
  });
});
