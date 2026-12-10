import { describe, expect, it } from 'vitest';
import type { MapProjectData, SystemClass } from './architecture';
import type { ViewData } from './view-data';
import { mapClassProjects } from './folder-tree';
import { listMapProjects } from './map-projects';

const makeClass = (path: string): SystemClass => ({ key: `ts:${path}`, name: path.split('/').at(-1) ?? path, path, members: [] });
const makeType = (name: string): SystemClass => ({ key: `cs:${name}`, name: name.split('.').at(-1) ?? name, path: `${name}.cs`, members: [] });

const main = makeClass('web/main.ts');
const page = makeClass('web/src/eform/productionRecord/pages/RecordPage.tsx');
const program = makeType('Shop.Api.Program');
const service = makeType('Shop.Api.Orders.OrderService');
const rule = makeType('Shop.Api.Orders.Rules.PriceRule');
const groups: MapProjectData[] = [
  { name: 'web', path: 'web/tsconfig.json', region: 'frontend', modules: [{ name: '.', classes: [main.key] }] },
  { name: 'eform/productionRecord', path: 'web/tsconfig.json', region: 'frontend', modules: [{ name: 'src/eform/productionRecord/pages', classes: [page.key] }] },
  {
    name: 'Shop.Api', path: 'api/Shop.Api.csproj', region: 'backend',
    modules: [{ name: 'Shop.Api', classes: [program.key] }, { name: 'Shop.Api.Orders', classes: [service.key] }, { name: 'Shop.Api.Orders.Rules', classes: [rule.key] }],
  },
];
const report = {
  nodes: [], edges: [], cards: [], review: { changes: [], units: [] },
  architecture: { map: { projects: [{ name: 'all', path: '', region: 'backend', modules: [{ name: 'all', classes: [main, page, program, service, rule] }] }] }, groups },
} as unknown as ViewData;

describe('ViewData 的專案分組', () => {
  it('專案模組裡的類別 key 換回類別本身', () => {
    const [, , backend] = listMapProjects(report);

    expect(backend?.modules.map((module) => module.classes.map((cls) => cls.name))).toEqual([['Program'], ['OrderService'], ['PriceRule']]);
  });

  it('查得到每個類別在哪一個專案分組；前端照功能切成好幾組', () => {
    expect(mapClassProjects(report).get(page.key)).toBe('eform/productionRecord');
    expect(mapClassProjects(report).get(rule.key)).toBe('Shop.Api');
  });
});
