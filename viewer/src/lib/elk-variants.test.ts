import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import demoText from '../../demo/report.json?raw';
import mockText from '../../demo/mock-extensions.json?raw';
import { buildArchitectureStructure } from './architecture-canvas';
import type { ElkNodeJson } from './elk-graph';
import { readElkLayout } from './elk-result';
import { listPackedVariants, listReviewVariants, selectClosestVariant, type LaidOutVariant } from './elk-variants';
import { formatRestKey, listFolderKeys } from './folder-tree';
import { parseReport } from './parse-report';
import { buildReviewStructure } from './review-canvas';
import { mergeSignatureChanges } from './review-changes';
import { buildReviewUnits } from './review-units';

const report = parseReport(JSON.stringify({ ...JSON.parse(demoText), ...JSON.parse(mockText) }));
const sized = (width: number, height: number): ElkNodeJson => ({ id: 'root', width, height });

function listPackedNodes(node: ElkNodeJson): ElkNodeJson[] {
  return [node, ...(node.children ?? []).flatMap(listPackedNodes)];
}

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
    const changes = mergeSignatureChanges(report);
    const unit = buildReviewUnits(report, changes).page[0];
    const structure = unit && buildReviewStructure({ report, changes, unit, enabledPathKeys: new Set(unit.paths.map((path) => path.key)), expandedCards: new Set() });
    const variants = structure ? listReviewVariants(structure, 1.6) : [];

    expect(variants.map((variant) => variant.arrangement)).toEqual(['right', 'down', 'wrap']);
    expect(variants.every((variant) => variant.graph.layoutOptions?.['elk.algorithm'] === 'layered')).toBe(true);
    expect(variants[1]?.graph.layoutOptions?.['elk.direction']).toBe('DOWN');
    expect(variants[2]?.graph.layoutOptions?.['elk.layered.wrapping.strategy']).toBe('SINGLE_EDGE');
  });
});

describe('系統架構打包成接近畫面的比例', () => {
  const folderKeys = listFolderKeys(report);
  const structure = buildArchitectureStructure({ report, expandedModules: new Set([...folderKeys, ...folderKeys.map(formatRestKey)]), expandedCards: new Set() });

  it('每個有子節點的群組都用 rectpacking，卡片本身不設排法', () => {
    const [variant] = listPackedVariants(structure, 1.8);
    const nodes = variant ? listPackedNodes(variant.graph) : [];

    expect(nodes.filter((node) => (node.children ?? []).length > 0).every((node) => node.layoutOptions?.['elk.algorithm'] === 'rectpacking')).toBe(true);
    expect(nodes.filter((node) => (node.children ?? []).length === 0).some((node) => node.layoutOptions?.['elk.algorithm'] !== undefined)).toBe(false);
  });

  it('排出來的長寬比離畫面比例不到兩倍，卡片互不重疊', async () => {
    const [variant] = listPackedVariants(structure, 1.8);
    const laid = variant && await new ELK().layout(variant.graph as never) as unknown as ElkNodeJson;
    const layout = laid && readElkLayout(laid, structure.groups, structure.cards);
    const ratio = (laid?.width ?? 0) / (laid?.height ?? 1);
    const cards = layout?.cards ?? [];
    const overlapping = cards.filter((card, index) => cards.slice(index + 1).some((other) => card.x < other.x + 320 && other.x < card.x + 320 && card.y < other.y + other.height && other.y < card.y + card.height));

    expect(ratio).toBeGreaterThan(0.9);
    expect(ratio).toBeLessThan(3.6);
    expect(overlapping.map((card) => card.id)).toEqual([]);
  }, 30000);
});
