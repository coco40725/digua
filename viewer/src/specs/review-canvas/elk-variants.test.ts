import { describe, expect, it } from 'vitest';
import type { ElkNodeJson } from '../../layout/elk-graph';
import { selectClosestVariant, type LaidOutVariant } from '../../layout/elk-variants';

const sized = (width: number, height: number): ElkNodeJson => ({ id: 'root', width, height });

describe('功能：MR 審核的畫布', () => {
  describe('規則：排法照畫面的長寬挑，左到右、上到下或折行', () => {
    it('畫面很寬用左到右，偏直的用上到下，中間的用折行', () => {
      const variants: LaidOutVariant[] = [
        { arrangement: 'right', root: sized(4300, 1500) },
        { arrangement: 'down', root: sized(2800, 3100) },
        { arrangement: 'wrap', root: sized(3300, 2400) },
      ];

      expect(selectClosestVariant(variants, 1.6)?.arrangement).toBe('wrap');
      expect(selectClosestVariant(variants, 3)?.arrangement).toBe('right');
      expect(selectClosestVariant(variants, 0.9)?.arrangement).toBe('down');
    });
  });
});
