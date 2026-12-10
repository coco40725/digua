import { describe, expect, it } from 'vitest';
import { splitCodeTokens, type CodeLanguage } from './code-tokens';

const describeTokens = (source: string, language?: CodeLanguage) => splitCodeTokens(source, language).filter((token) => token.text.trim() !== '' && token.kind !== 'plain').map((token) => `${token.kind}:${token.text}`);

describe('詳情裡的程式碼照 IDE 的慣例上色', () => {
  it('TS 簽章：關鍵字、函式名、參數、型別分開', () => {
    expect(describeTokens('export async function answerMeasure(source: MeasureSource): Promise<MeasureAnswer>')).toEqual([
      'control:export', 'keyword:async', 'keyword:function', 'function:answerMeasure', 'variable:source', 'type:MeasureSource', 'type:Promise', 'type:MeasureAnswer',
    ]);
  });

  it('泛型呼叫也算函式名；字串、數字、註解各自上色', () => {
    expect(describeTokens('return load<Row>("orders", 30); // retry')).toEqual(['control:return', 'function:load', 'type:Row', 'string:"orders"', 'number:30', 'comment:// retry']);
  });

  it('C# 的插值字串與 private 這類修飾詞', () => {
    expect(describeTokens('private string Path => $"/{alias}/_search";')).toEqual(['keyword:private', 'keyword:string', 'type:Path', 'string:$"/{alias}/_search"']);
  });

  it('SQL 只把關鍵字上色，不分大小寫，表名和欄位維持原色', () => {
    expect(describeTokens('select id FROM shop.orders WHERE total > 0', 'sql')).toEqual(['keyword:select', 'keyword:FROM', 'keyword:WHERE', 'number:0']);
  });

  it('上色不改動原文：把所有片段接回去等於原本的字串', () => {
    const source = 'const x = a?.b ?? "c" /* d */;\n  return x;';

    expect(splitCodeTokens(source).map((token) => token.text).join('')).toBe(source);
  });
});
