import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import type { ElkNodeJson } from './elk-graph';
import { listReviewVariants, selectClosestVariant, type LaidOutVariant } from './elk-variants';
import { parseViewData } from '../view-data/parse-view-data';
import { buildReviewStructure } from './review-canvas';
import { listReviewChanges } from '../view-data/review-changes';
import { buildReviewUnits } from '../view-data/review-units';

const report = parseViewData(demoText);
const sized = (width: number, height: number): ElkNodeJson => ({ id: 'root', width, height });

describe('依畫面比例挑排法', () => {
  it('挑長寬比最接近畫面的那一種', () => {
    const variants: LaidOutVariant[] = [
      { arrangement: 'right', root: sized(4300, 1500) },
      { arrangement: 'down', root: sized(2800, 3100) },
      { arrangement: 'wrap', root: sized(3300, 2400) },
    ];

    expect(selectClosestVariant(variants, 1.6)?.arrangement).toBe('wrap');
    expect(selectClosestVariant(variants, 3)?.arrangement).toBe('right');
    expect(selectClosestVariant(variants, 0.9)?.arrangement).toBe('down');
  });

  it('MR 頁準備左到右、上到下、折排三種，都用分層排版讓線在框裡繞', () => {
    const changes = listReviewChanges(report);
    const unit = buildReviewUnits(report).page[0];
    const structure = unit && buildReviewStructure({ report, changes, unit, enabledPathKeys: new Set(unit.paths.map((path) => path.key)), expandedCards: new Set() });
    const variants = structure ? listReviewVariants(structure, 1.6) : [];

    expect(variants.map((variant) => variant.arrangement)).toEqual(['right', 'down', 'wrap']);
    expect(variants.every((variant) => variant.graph.layoutOptions?.['elk.algorithm'] === 'layered')).toBe(true);
    expect(variants[1]?.graph.layoutOptions?.['elk.direction']).toBe('DOWN');
    expect(variants[2]?.graph.layoutOptions?.['elk.layered.wrapping.strategy']).toBe('SINGLE_EDGE');
  });
});
