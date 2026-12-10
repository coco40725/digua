import { describe, expect, it } from 'vitest';
import { MESSAGES } from './messages';
import { resolveLocale } from './locale';
import { sourceFiles } from '../test/sourceFiles';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Map<string, string> {
  return new Map(Object.entries(tree).flatMap(([key, value]) => (typeof value === 'string' ? [[`${prefix}${key}`, value] as const] : [...flatten(value, `${prefix}${key}.`)])));
}

const listPlaceholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();
const english = flatten(MESSAGES.en as Tree);
const chinese = flatten(MESSAGES['zh-TW'] as Tree);
const CJK = /[㐀-鿿＀-￯　-〿]/;
const SOURCES = sourceFiles().filter((file) => !file.path.startsWith('src/i18n/'));
const DYNAMIC_PREFIXES = SOURCES.flatMap((file) => [...file.text.matchAll(/`([\w.]+\.)\$\{/g)].map((match) => match[1] ?? ''));
const QUOTES = ["'", '"', '`'];
const isQuoted = (key: string) => SOURCES.some((file) => QUOTES.some((quote) => file.text.includes(`${quote}${key}${quote}`)));
const isUsed = (key: string) => isQuoted(key) || DYNAMIC_PREFIXES.some((prefix) => key.startsWith(prefix));

describe('語系檔', () => {
  it('英文和中文的 key 一模一樣，少翻一句就紅', () => {
    expect([...chinese.keys()].sort()).toEqual([...english.keys()].sort());
  });

  it('同一句的兩種語言用到同樣的參數，不會一邊有 {count} 一邊沒有', () => {
    const mismatched = [...english].filter(([key, text]) => listPlaceholders(text).join() !== listPlaceholders(chinese.get(key) ?? '').join());

    expect(mismatched).toEqual([]);
  });

  it('每個 key 都有程式用到，畫面拿掉了就一起刪', () => {
    expect([...english.keys()].filter((key) => !isUsed(key))).toEqual([]);
  });

  it('英文語系檔裡沒有中文字，語言切換的那一行除外', () => {
    const leaked = [...english].filter(([key, text]) => CJK.test(text) && key !== 'common.language.zhTW');

    expect(leaked).toEqual([]);
  });
});

describe('決定語系', () => {
  it('使用者選過就照選的', () => {
    expect(resolveLocale('en', ['zh-TW'])).toBe('en');
  });

  it('沒選過時，瀏覽器語言是中文就用繁體中文，其他一律英文', () => {
    expect(resolveLocale(null, ['zh-CN', 'en'])).toBe('zh-TW');
    expect(resolveLocale(null, ['fr-FR', 'en'])).toBe('en');
    expect(resolveLocale('xx', [])).toBe('en');
  });
});
