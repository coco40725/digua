import { describe, expect, it } from 'vitest';
import type { DependencyMap } from '../../view-data/architecture';
import { listFocusOrigins } from '../../filter/focus-origins';

const MAP: DependencyMap = {
  units: [
    { id: 'frontend:components', name: 'components', kind: 'folder', region: 'frontend', class_count: 1 },
    { id: 'frontend:components/editor', name: 'editor', kind: 'folder', region: 'frontend', parent: 'frontend:components', class_count: 1 },
    { id: 'ts:frontend/src/components/editor/draft.ts', name: 'draft.ts', kind: 'class', region: 'frontend', parent: 'frontend:components/editor', class_count: 0 },
    { id: 'ts:frontend/src/main.ts', name: 'main.ts', kind: 'class', region: 'frontend', class_count: 0 },
  ],
  externals: [],
  levels: [],
};

describe('功能：局部圖', () => {
  describe('規則：寫出選到的東西在相依地圖的哪一層', () => {
    it('從最上層一路寫到它在的那一層', () => {
      const origins = listFocusOrigins(MAP, [{ targetId: 'class:ts:frontend/src/components/editor/draft.ts', name: 'draft.ts' }]);

      expect(origins).toEqual([{ targetId: 'class:ts:frontend/src/components/editor/draft.ts', name: 'draft.ts', scopeNames: ['components', 'editor'] }]);
    });

    it('選到方法時，照它的類別找', () => {
      const origins = listFocusOrigins(MAP, [{ targetId: 'ts:frontend/src/main.ts#render', name: 'render · main.ts' }]);

      expect(origins[0]?.scopeNames).toEqual([]);
    });

    it('地圖上找不到就不寫', () => {
      const missing = { targetId: 'class:ts:frontend/src/main.test.ts', name: 'main.test.ts' };

      expect(listFocusOrigins(MAP, [missing])).toEqual([missing]);
      expect(listFocusOrigins(undefined, [{ targetId: 'class:ts:frontend/src/main.ts', name: 'main.ts' }])[0]?.scopeNames).toBeUndefined();
    });
  });
});
