import { describe, expect, it } from 'vitest';
import { parseViewData } from '../../view-data/parse-view-data';

describe('功能：相依地圖', () => {
  describe('規則：泛型類別寫出型別參數，跟同名的一般類別分得開', () => {
    it('讀報告時自動補上 `<T>`', () => {
      const parsed = parseViewData(JSON.stringify({
        version: 1,
        cards: [{ key: 'cs:App.MinJsonResult`1', kind: 'class', title: 'MinJsonResult`1', region: 'backend' }],
        architecture: {
          map: { projects: [{ name: 'App', path: 'App', region: 'backend', modules: [{ name: 'App', classes: [{ key: 'cs:App.MinJsonResult`1', name: 'MinJsonResult', path: 'MinJsonResult.cs', kind: 'class', members: [] }] }] }], entrypoints: [] },
          dependencies: { units: [{ id: 'cs:App.MinJsonResult', name: 'MinJsonResult', kind: 'class', region: 'backend', class_count: 0 }, { id: 'cs:App.MinJsonResult`1', name: 'MinJsonResult', kind: 'class', region: 'backend', class_count: 0 }], externals: [], levels: [] },
        },
      }));

      expect(parsed.cards[0]?.title).toBe('MinJsonResult<T>');
      expect(parsed.architecture?.dependencies?.units.map((unit) => unit.name)).toEqual(['MinJsonResult', 'MinJsonResult<T>']);
      expect(parsed.architecture?.map.projects[0]?.modules[0]?.classes[0]?.name).toBe('MinJsonResult<T>');
    });
  });
});
