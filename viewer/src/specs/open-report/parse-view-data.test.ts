import { describe, expect, it } from 'vitest';
import { parseViewData } from '../../view-data/parse-view-data';

describe('功能：打開報告', () => {
  describe('規則：報告是別的版本的 digua 做的，請人重新分析', () => {
    it('很舊沒寫版本的，或版本不同的，都提示重新分析', () => {
      expect(() => parseViewData('{"base":"a","graph":{}}')).toThrow('digua analyze');
      expect(() => parseViewData('{"version":2}')).toThrow('digua analyze');
    });
  });
});
