import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../i18n/messages';
import { resolveLocale } from '../../i18n/locale';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Map<string, string> {
  return new Map(Object.entries(tree).flatMap(([key, value]) => (typeof value === 'string' ? [[`${prefix}${key}`, value] as const] : [...flatten(value, `${prefix}${key}.`)])));
}
const english = flatten(MESSAGES.en as Tree);
const CJK = /[㐀-鿿＀-￯　-〿]/;

describe('功能：畫面語言', () => {
  describe('規則：沒選過語言時照瀏覽器：中文用繁體中文，其他用英文；選過就照選的', () => {
    it('瀏覽器是中文，但選過英文，就用英文', () => {
      expect(resolveLocale('en', ['zh-TW'])).toBe('en');
    });

    it('簡體中文的瀏覽器看到繁體中文，法文的看到英文', () => {
      expect(resolveLocale(null, ['zh-CN', 'en'])).toBe('zh-TW');
      expect(resolveLocale(null, ['fr-FR', 'en'])).toBe('en');
      expect(resolveLocale('xx', [])).toBe('en');
    });
  });

  describe('規則：英文畫面裡不會漏出中文', () => {
    it('英文文案逐句檢查，只有切換語言的按鈕寫中文', () => {
      const leaked = [...english].filter(([key, text]) => CJK.test(text) && key !== 'common.language.zhTW');

      expect(leaked).toEqual([]);
    });
  });
});
