import { describe, expect, it } from 'vitest';
import { buildFolderTree, listFolderKeys, mapFolderChains, type FolderNode } from './folder-tree';
import type { ImpactReport, SystemClass, SystemProject } from './report-model';

const makeClass = (path: string): SystemClass => ({ key: `ts:${path}`, name: path.split('/').at(-1) ?? path, path, members: [] });
const makeType = (name: string): SystemClass => ({ key: `cs:${name}`, name: name.split('.').at(-1) ?? name, path: `${name}.cs`, members: [] });

const frontend: SystemProject = {
  name: 'web', path: 'web/tsconfig.json', region: 'frontend',
  modules: [
    { name: '.', classes: [makeClass('web/main.ts')] },
    { name: 'src/eform/productionRecord/pages', classes: [makeClass('web/src/eform/productionRecord/pages/RecordPage.tsx'), makeClass('web/src/eform/productionRecord/pages/HomePage.tsx')] },
    { name: 'src/eform/productionRecord/hooks', classes: [makeClass('web/src/eform/productionRecord/hooks/useRecord.ts')] },
    { name: 'src/api', classes: [makeClass('web/src/api/client.ts')] },
    { name: 'e2e/support', classes: [makeClass('web/e2e/support/drivers.ts')] },
  ],
};

const backend: SystemProject = {
  name: 'Shop.Api', path: 'api/Shop.Api.csproj', region: 'backend',
  modules: [
    { name: 'Shop.Api', classes: [makeType('Shop.Api.Program')] },
    { name: 'Shop.Api.Orders', classes: [makeType('Shop.Api.Orders.OrderService')] },
    { name: 'Shop.Api.Orders.Rules', classes: [makeType('Shop.Api.Orders.Rules.PriceRule')] },
  ],
};

const report = { system_map: { projects: [frontend, backend], links: [] } } as unknown as ImpactReport;

const describeTree = (folder: FolderNode): string[] => folder.folders.flatMap((child) => [`${child.label}(${child.fileCount})`, ...describeTree(child).map((line) => `  ${line}`)]);

describe('buildFolderTree', () => {
  it('資料夾照目錄一層一層巢狀，只有一個子資料夾的層併成一行；src 底下的資料夾直接放在專案第一層', () => {
    const root = buildFolderTree(frontend);

    expect(root.classes.map((cls) => cls.name)).toEqual(['main.ts']);
    expect(describeTree(root)).toEqual([
      'api(1)',
      'e2e/support(1)',
      'eform/productionRecord(3)',
      '  hooks(1)',
      '  pages(2)',
    ]);
  });

  it('資料夾最多兩層：第二層以下的資料夾併成一個群組，名字寫相對路徑', () => {
    const deep: SystemProject = {
      ...frontend,
      name: 'web-deep',
      modules: [
        { name: 'src/eform/productionRecord/sections', classes: [makeClass('web/src/eform/productionRecord/sections/Head.tsx')] },
        { name: 'src/eform/productionRecord/sections/guided', classes: [makeClass('web/src/eform/productionRecord/sections/guided/Step.tsx'), makeClass('web/src/eform/productionRecord/sections/guided/Next.tsx')] },
        { name: 'src/eform/processPatrol', classes: [makeClass('web/src/eform/processPatrol/Patrol.tsx')] },
        { name: 'src/api', classes: [makeClass('web/src/api/client.ts')] },
      ],
    };

    expect(describeTree(buildFolderTree(deep))).toEqual([
      'api(1)',
      'eform(4)',
      '  processPatrol(1)',
      '  productionRecord/sections(1)',
      '  productionRecord/sections/guided(2)',
    ]);
  });

  it('src 根目錄自己有檔案時，留一張只裝那些檔案的 src', () => {
    const withEntry: SystemProject = { ...frontend, name: 'web-entry', modules: [...frontend.modules, { name: 'src', classes: [makeClass('web/src/App.tsx')] }] };

    expect(describeTree(buildFolderTree(withEntry)).filter((line) => !line.startsWith(' '))).toEqual(['api(1)', 'e2e/support(1)', 'eform/productionRecord(3)', 'src(1)']);
  });

  it('名字只留最後一段，完整路徑另外記著', () => {
    const merged = buildFolderTree(frontend).folders[2];

    expect(merged?.label).toBe('eform/productionRecord');
    expect(merged?.path).toBe('src/eform/productionRecord');
    expect(merged?.key).toBe('module:web/src/eform/productionRecord');
    expect(merged?.folders[1]?.key).toBe('module:web/src/eform/productionRecord/pages');
  });

  it('後端的 namespace 用點分層；專案底下只有一個 namespace 時直接攤在專案裡', () => {
    const root = buildFolderTree(backend);

    expect(root.classes.map((cls) => cls.name)).toEqual(['Program']);
    expect(describeTree(root)).toEqual(['Orders(2)', '  Rules(1)']);
    expect(root.folders[0]?.key).toBe('module:Shop.Api/Shop.Api.Orders');
  });
});

describe('資料夾的展開', () => {
  it('每個類別記著從專案根到它所在資料夾的那一串資料夾', () => {
    const chains = mapFolderChains(report);

    expect(chains.get('ts:web/src/eform/productionRecord/pages/RecordPage.tsx')).toEqual([
      'module:web/src/eform/productionRecord', 'module:web/src/eform/productionRecord/pages',
    ]);
    expect(chains.get('ts:web/main.ts')).toEqual([]);
    expect(chains.get('cs:Shop.Api.Orders.Rules.PriceRule')).toEqual(['module:Shop.Api/Shop.Api.Orders', 'module:Shop.Api/Shop.Api.Orders.Rules']);
  });

  it('列得出全部的資料夾（不含專案本身）', () => {
    expect(listFolderKeys(report)).toHaveLength(7);
  });
});
