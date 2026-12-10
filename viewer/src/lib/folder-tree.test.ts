import { describe, expect, it } from 'vitest';
import type { FolderNodeData, MapProjectData, SystemClass } from '../view-data/architecture';
import type { ViewData } from '../view-data/view-data';
import { listFolderKeys, mapClassProjects, mapFolderChains } from './folder-tree';
import { listMapProjects } from './map-projects';

const makeClass = (path: string): SystemClass => ({ key: `ts:${path}`, name: path.split('/').at(-1) ?? path, path, members: [] });
const makeType = (name: string): SystemClass => ({ key: `cs:${name}`, name: name.split('.').at(-1) ?? name, path: `${name}.cs`, members: [] });
const folder = (key: string, classes: SystemClass[], folders: FolderNodeData[] = []): FolderNodeData => ({
  key, label: key.split('/').at(-1) ?? key, path: key, classes: classes.map((cls) => cls.key), folders, file_count: classes.length,
});

const main = makeClass('web/main.ts');
const page = makeClass('web/src/eform/productionRecord/pages/RecordPage.tsx');
const program = makeType('Shop.Api.Program');
const service = makeType('Shop.Api.Orders.OrderService');
const rule = makeType('Shop.Api.Orders.Rules.PriceRule');
const groups: MapProjectData[] = [
  { name: 'web', path: 'web/tsconfig.json', region: 'frontend', modules: [{ name: '.', classes: [main.key] }], root: folder('project:web', [main]) },
  {
    name: 'eform/productionRecord', path: 'web/tsconfig.json', region: 'frontend',
    modules: [{ name: 'src/eform/productionRecord/pages', classes: [page.key] }],
    root: folder('project:eform/productionRecord', [], [folder('module:eform/productionRecord/src/eform/productionRecord/pages', [page])]),
  },
  {
    name: 'Shop.Api', path: 'api/Shop.Api.csproj', region: 'backend',
    modules: [{ name: 'Shop.Api', classes: [program.key] }, { name: 'Shop.Api.Orders', classes: [service.key] }, { name: 'Shop.Api.Orders.Rules', classes: [rule.key] }],
    root: folder('project:Shop.Api', [program], [folder('module:Shop.Api/Shop.Api.Orders', [service], [folder('module:Shop.Api/Shop.Api.Orders.Rules', [rule])])]),
  },
];
const report = {
  nodes: [], edges: [], cards: [], review: { changes: [], units: [] },
  architecture: { map: { projects: [{ name: 'all', path: '', region: 'backend', modules: [{ name: 'all', classes: [main, page, program, service, rule] }] }], links: [] }, groups },
} as unknown as ViewData;

describe('ViewData 的資料夾樹', () => {
  it('資料夾裡的類別 key 換回類別本身，專案的模組也是', () => {
    const [, feature, backend] = listMapProjects(report);

    expect(feature?.root.folders[0]?.classes.map((cls) => cls.name)).toEqual(['RecordPage.tsx']);
    expect(backend?.modules.map((module) => module.classes.map((cls) => cls.name))).toEqual([['Program'], ['OrderService'], ['PriceRule']]);
  });
});

describe('資料夾的展開', () => {
  it('每個類別記著從專案根到它所在資料夾的那一串資料夾；前端照功能切成一框一框', () => {
    const chains = mapFolderChains(report);

    expect(chains.get(page.key)).toEqual(['module:eform/productionRecord/src/eform/productionRecord/pages']);
    expect(chains.get(main.key)).toEqual([]);
    expect(chains.get(rule.key)).toEqual(['module:Shop.Api/Shop.Api.Orders', 'module:Shop.Api/Shop.Api.Orders.Rules']);
    expect(mapClassProjects(report).get(page.key)).toBe('eform/productionRecord');
  });

  it('列得出全部的資料夾（不含專案本身）', () => {
    expect(listFolderKeys(report)).toHaveLength(3);
  });
});
