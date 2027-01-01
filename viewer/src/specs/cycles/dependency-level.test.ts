import { describe, expect, it } from 'vitest';
import type { DependencyMap, DependencyUnit } from '../../view-data/architecture';
import { selectDependencyLevel } from '../../filter/dependency-level';

const createUnit = (id: string, kind: DependencyUnit['kind'], parent?: string): DependencyUnit => ({
  id, name: id.split(/[:/]/).at(-1) ?? id, kind, region: 'backend', parent, class_count: 1,
});

const ring = (from: string, to: string, count: number) => ({ from: `frontend:${from}`, to: `frontend:${to}`, count, kinds: { calls: count }, in_cycle: true });
const folder = (name: string): DependencyUnit => ({ ...createUnit(`frontend:${name}`, 'folder'), region: 'frontend' });
const cycleBreaks = [{ references: 1, exact: true, edges: [{ from: 'frontend:model', to: 'frontend:eform', count: 1 }] }];
const CYCLE_MAP: DependencyMap = {
  units: ['model', 'eform', 'insight', 'lib'].map(folder),
  externals: [],
  levels: [{
    units: [{ id: 'frontend:model', rank: 1, cycle: 0 }, { id: 'frontend:eform', rank: 1, cycle: 0 }, { id: 'frontend:insight', rank: 1, cycle: 0 }, { id: 'frontend:lib', rank: 2 }],
    edges: [ring('eform', 'model', 209), ring('insight', 'model', 84), ring('model', 'eform', 1), ring('insight', 'eform', 3), ring('eform', 'insight', 2), { from: 'frontend:model', to: 'frontend:lib', count: 4, kinds: { calls: 4 } }],
    cycles: [['frontend:eform', 'frontend:insight', 'frontend:model']],
    cycle_breaks: cycleBreaks,
  }],
};

describe('功能：循環相依', () => {
  describe('規則：循環裡的卡寫出跟幾個成員互相用到', () => {
    it('寫出幾個成員用到它、它用到幾個，循環外的不算', () => {
      const level = selectDependencyLevel(CYCLE_MAP, null);
      const linksById = new Map(level?.cards.map((card) => [card.unit.name, card.cycleLinks]));

      expect(linksById.get('model')).toEqual({ usedBy: 2, uses: 1 });
      expect(linksById.get('eform')).toEqual({ usedBy: 2, uses: 2 });
      expect(linksById.get('lib')).toBeUndefined();
      expect(level?.cycleBreaks).toEqual(cycleBreaks);
    });
  });
});
