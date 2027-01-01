import { describe, expect, it } from 'vitest';
import { splitCodeTokens, type CodeLanguage } from '../../layout/code-tokens';

const describeTokens = (source: string, language?: CodeLanguage) => splitCodeTokens(source, language).filter((token) => token.text.trim() !== '' && token.kind !== 'plain').map((token) => `${token.kind}:${token.text}`);

describe('功能：詳細資料', () => {
  describe('規則：細節裡的程式碼照種類上色，內容一字不改', () => {
    it('TypeScript 的關鍵字、函式名、參數、型別各一種顏色', () => {
      expect(describeTokens('export async function answerMeasure(source: MeasureSource): Promise<MeasureAnswer>')).toEqual([
        'control:export', 'keyword:async', 'keyword:function', 'function:answerMeasure', 'variable:source', 'type:MeasureSource', 'type:Promise', 'type:MeasureAnswer',
      ]);
    });

    it('字串、數字、註解各自上色', () => {
      expect(describeTokens('return load<Row>("orders", 30); // retry')).toEqual(['control:return', 'function:load', 'type:Row', 'string:"orders"', 'number:30', 'comment:// retry']);
    });

    it('C# 的 `private` 和 `$"…"` 字串也認得', () => {
      expect(describeTokens('private string Path => $"/{alias}/_search";')).toEqual(['keyword:private', 'keyword:string', 'type:Path', 'string:$"/{alias}/_search"']);
    });

    it('SQL 只有關鍵字上色，大小寫都認得', () => {
      expect(describeTokens('select id FROM shop.orders WHERE total > 0', 'sql')).toEqual(['keyword:select', 'keyword:FROM', 'keyword:WHERE', 'number:0']);
    });

    it('上色前後的文字一模一樣', () => {
      const source = 'const x = a?.b ?? "c" /* d */;\n  return x;';

      expect(splitCodeTokens(source).map((token) => token.text).join('')).toBe(source);
    });
  });
});
