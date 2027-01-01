import { describe, expect, it } from 'vitest';
import { measureGroupHeadingWidth } from '../../layout/elk-graph';

describe('功能：MR 審核的畫布', () => {
  describe('規則：卡片夠寬，名字和說明都放得下，不截斷', () => {
    it('框也會變寬，放得下整行框名', () => {
      const short = measureGroupHeadingWidth({ label: 'i18n', level: 1 });
      const long = measureGroupHeadingWidth({ label: 'eform/productionRecord › formService/features/resumePosition', level: 1 });

      expect(long).toBeGreaterThan(short);
      expect(long).toBeGreaterThan(420);
    });
  });
});
