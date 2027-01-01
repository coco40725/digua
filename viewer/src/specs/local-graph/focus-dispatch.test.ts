import { describe, expect, it } from 'vitest';
import { buildFocusStructure } from '../../layout/focus-canvas';
import type { SystemProject } from '../../view-data/architecture';
import type { SystemClass } from '../../view-data/raw/architecture';
import { createFlatGroups, createViewData } from '../../test/view-data-fixtures';

const cls = (key: string, members: string[], uses: SystemClass['uses'] = []): SystemClass => ({ key, name: key.split('.').at(-1) ?? key, path: `src/${key}.cs`, members, uses });

const projects = [
  {
    name: 'Shop.Api', path: 'Shop.Api', region: 'backend', modules: [
      { name: 'Shop.Api', classes: [cls('Shop.Api.Mutation', ['Save'], [
        { target: 'class:Shop.Core.IHandler', kind: 'calls', member: 'Save', target_member: 'Execute' },
        { target: 'class:Shop.Core.SaveHandler', kind: 'runs', member: 'Save', target_member: 'Execute', registration: { path: 'backend/Shop.Api/Startup.cs', line: 12 } },
      ])] },
    ],
  },
  {
    name: 'Shop.Core', path: 'Shop.Core', region: 'backend', modules: [
      { name: 'Shop.Core', classes: [
        cls('Shop.Core.IHandler', ['Execute'], [
          { target: 'class:Shop.Core.SaveHandler', kind: 'implements', member: 'Execute', target_member: 'Execute' },
          { target: 'class:Shop.Core.CorrectHandler', kind: 'implements', member: 'Execute', target_member: 'Execute' },
          { target: 'class:Shop.Core.handlerFactory', kind: 'implements', member: 'Execute', target_member: 'createHandler', structural: true },
        ]),
        cls('Shop.Core.SaveHandler', ['Execute']),
        cls('Shop.Core.CorrectHandler', ['Execute']),
        cls('Shop.Core.handlerFactory', ['createHandler']),
      ] },
    ],
  },
] as unknown as SystemProject[];
const report = createViewData({ architecture: { map: { projects, links: [] }, groups: createFlatGroups(projects) } });

describe('功能：局部圖', () => {
  describe('規則：呼叫介面時，畫出真正執行的實作和註冊它的那一行', () => {
    it('線寫「實際執行」，卡片底部寫「DI 註冊：Startup.cs:12」，沒執行到的實作不畫', () => {
      const structure = buildFocusStructure({ report, starts: new Map([['class:Shop.Api.Mutation', 'both']]), expandedCards: new Set() });
      const runs = structure.edges.find((edge) => edge.kind === 'runs');

      expect(structure.cards.map((card) => card.id).sort()).toEqual(['class:Shop.Api.Mutation', 'class:Shop.Core.IHandler', 'class:Shop.Core.SaveHandler']);
      expect(runs?.target).toBe('class:Shop.Core.SaveHandler');
      expect(runs?.label).toBe('實際執行');
      expect(structure.cards.find((card) => card.id === 'class:Shop.Core.SaveHandler')?.footer).toEqual(['DI 註冊：Startup.cs:12']);
    });
  });

  describe('規則：類別寫出它實作什麼介面，線上寫「實作」', () => {
    it('用物件填進介面的，線上不寫「實作」', () => {
      const structure = buildFocusStructure({ report, starts: new Map([['class:Shop.Core.IHandler', 'down']]), expandedCards: new Set() });
      const describeEdge = (target: string) => structure.edges.filter((edge) => edge.target === target).map((edge) => [edge.kind, edge.label]);

      expect(describeEdge('class:Shop.Core.CorrectHandler')).toEqual([['implements', '實作']]);
      expect(describeEdge('class:Shop.Core.handlerFactory')).toEqual([['references', undefined]]);
    });
  });
});
