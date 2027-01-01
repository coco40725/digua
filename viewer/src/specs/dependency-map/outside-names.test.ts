import { describe, expect, it } from 'vitest';
import { splitDependencyBoundary } from '../../filter/dependency-boundary';
import type { DependencyCard, DependencyLevelView } from '../../filter/dependency-level';
import type { DependencyEdge, DependencyUnit } from '../../view-data/architecture';
import { OUTSIDE_NAMES, placeOutsideNames, type OutsideRow } from '../../layout/outside-names';

const createUnit = (id: string, name = id): DependencyUnit => ({ id, name, kind: 'namespace', region: 'backend', class_count: 1, parent: 'scope' });
const createCard = (id: string, order: number): DependencyCard => ({ unit: createUnit(id), rank: order, order, isolated: false, expandable: false });
const link = (from: string, to: string, marks: Partial<DependencyEdge> = {}): DependencyEdge => ({ from, to, count: 1, kinds: { calls: 1 }, ...marks });

function createLevel(cards: DependencyCard[], outside: DependencyUnit[], edges: DependencyEdge[]): DependencyLevelView {
  return { scope: createUnit('scope'), trail: [], cards, outside, externals: [], edges, cycles: [], cycleBreaks: [], skippedTestClasses: 0, skippedRootFiles: 0 };
}

const listTexts = (row: OutsideRow | undefined) => row?.lines.flatMap((line) => line.names).map((name) => name.text);

const CORE = createLevel(
  [createCard('a', 0), createCard('b', 1), createCard('c', 2)],
  [createUnit('api', 'Ims.Api'), createUnit('service', 'Ims.Service'), createUnit('infra', 'Ims.Infrastructure'), createUnit('redo', 'MesRedo')],
  [
    link('api', 'a'), link('service', 'a'), link('infra', 'a'),
    link('api', 'b'), link('service', 'b'), link('infra', 'b'),
    link('api', 'c'), link('infra', 'c'), link('redo', 'c', { violation: true }),
  ],
);

describe('功能：相依地圖', () => {
  describe('規則：展開一層後，外面的單元收成上下兩條，卡上寫出跟外面誰相連', () => {
    it('連到越多張卡的名字排越前面', () => {
      const boundary = splitDependencyBoundary(CORE);

      expect(boundary.users.map((item) => item.id)).toEqual(['api', 'infra', 'service', 'redo']);
      expect(boundary.linksByCard.get('c')?.users.map((one) => one.item.id)).toEqual(['api', 'infra', 'redo']);
    });

    it('名字都用 `Ims.` 開頭時卡片上省略，長條寫一次省略了什麼', () => {
      const names = placeOutsideNames(splitDependencyBoundary(CORE));

      expect(names.prefix).toBe('Ims.');
      expect(listTexts(names.byCard.get('c')?.shortRows[0])).toEqual(['Api', 'Infrastructure', 'MesRedo']);
    });

    it('省略後剩太短的寫全名，`Ims.UI` 不寫成 `UI`', () => {
      const level = createLevel([createCard('a', 0)], [createUnit('x', 'Ims.Api'), createUnit('y', 'Ims.UI'), createUnit('z', 'Ims.Core')], [link('x', 'a'), link('y', 'a'), link('z', 'a')]);

      expect(listTexts(placeOutsideNames(splitDependencyBoundary(level)).byCard.get('a')?.shortRows[0])).toEqual(['Api', 'Core', 'Ims.UI']);
    });

    it('卡片上一個方向最多寫兩行，放不下的寫還有幾個，展開後 12 個全部列出', () => {
      const outside = Array.from({ length: 12 }, (_, index) => createUnit(`o${index}`, `outsideFolder${index}`));
      const level = createLevel([createCard('a', 0)], outside, outside.map((unit) => link('a', unit.id)));
      const card = placeOutsideNames(splitDependencyBoundary(level)).byCard.get('a');
      const row = card?.shortRows[0];

      expect(row?.lines.length).toBeLessThanOrEqual(OUTSIDE_NAMES.maxLines);
      expect((row?.hidden ?? 0) + (row?.lines.flatMap((line) => line.names).length ?? 0)).toBe(12);
      expect(row?.hidden).toBeGreaterThan(0);
      expect(card?.fullRows[0]?.lines.flatMap((line) => line.names).length).toBe(12);
      expect(card?.fullHeight).toBeGreaterThan(card?.height ?? 0);
    });
  });
});
