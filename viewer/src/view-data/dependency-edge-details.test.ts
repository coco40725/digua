import { describe, expect, it } from 'vitest';
import type { DependencyDetailLevel } from './dependency-edge-details';
import { buildDependencyDetails, formatCycleSelectionId, formatEdgeSelectionId } from './dependency-edge-details';
import type { ViewData } from './view-data';

function buildFixtureReport(): ViewData {
  return {
    version: 1,
    base: 'a',
    head: 'b',
    review: { units: [], changes: [] },
    cards: [],
    nodes: [
      { id: 'sym:A.Run', card: 'cs:App.Controllers.OrderController', layer: 'api', name: 'OrderController.Run', member: 'Run', location: { path: 'App/Controllers/OrderController.cs', start_line: 10, end_line: 18 } },
      { id: 'sym:B.Exec', card: 'cs:App.Service.OrderService', layer: 'service', name: 'OrderService.Exec', member: 'Exec', location: { path: 'App/Service/OrderService.cs', start_line: 38, end_line: 46 } },
    ],
    edges: [
      { id: 'e1', from: 'sym:A.Run', to: 'sym:B.Exec', kind: 'calls' },
    ],
    architecture: {
      map: {
        projects: [{
          name: 'App',
          path: 'App',
          region: 'backend',
          modules: [{
            name: 'App',
            classes: [
              { key: 'cs:App.Controllers.OrderController', name: 'OrderController', path: 'App/Controllers/OrderController.cs', kind: 'class', members: ['Run'], uses: [{ target: 'cs:App.Service.OrderService', kind: 'calls' }] },
              { key: 'cs:App.Service.OrderService', name: 'OrderService', path: 'App/Service/OrderService.cs', kind: 'class', members: ['Exec'], uses: [{ target: 'cs:App.Controllers.OrderController', kind: 'references' }] },
            ],
          }],
        }],
        entrypoints: [],
      },
      dependencies: {
        units: [
          { id: 'folder:Controllers', name: 'Controllers', kind: 'folder', region: 'backend', class_count: 1 },
          { id: 'folder:Service', name: 'Service', kind: 'folder', region: 'backend', class_count: 1 },
          { id: 'cs:App.Controllers.OrderController', name: 'OrderController', kind: 'class', region: 'backend', parent: 'folder:Controllers', class_count: 1 },
          { id: 'cs:App.Service.OrderService', name: 'OrderService', kind: 'class', region: 'backend', parent: 'folder:Service', class_count: 1 },
        ],
        externals: [],
        levels: [],
      },
    },
  } as unknown as ViewData;
}

const LEVEL: DependencyDetailLevel = {
  edges: [
    { from: 'folder:Controllers', to: 'folder:Service', count: 3, kinds: { calls: 3 }, in_cycle: true },
    { from: 'folder:Service', to: 'folder:Controllers', count: 1, kinds: { references: 1 }, in_cycle: true },
  ],
  cycles: [['folder:Controllers', 'folder:Service']],
  cycleBreaks: [{
    references: 1,
    exact: true,
    edges: [{
      from: 'folder:Service',
      to: 'folder:Controllers',
      count: 1,
      sites: [{ path: 'App/Service/OrderService.cs', line: 42, kind: 'references', from: 'sym:B.Exec', to: 'sym:A.Run' }],
    }],
  }],
};

describe('buildDependencyDetails', () => {
  it('循環邊會列出具體檔案行號與成員引用，並帶出同循環的成員', () => {
    const detail = buildDependencyDetails(buildFixtureReport(), LEVEL, formatEdgeSelectionId('folder:Service', 'folder:Controllers'));

    expect(detail?.inCycle).toBe(true);
    expect(detail?.cycleMembers.map((member) => member.name)).toEqual(['Controllers', 'Service']);
    expect(detail?.sites).toEqual([{
      key: 'folder:Service->folder:Controllers:App/Service/OrderService.cs:42:0',
      fromGroup: 'OrderService',
      fromLabel: 'OrderService.Exec',
      toLabel: 'OrderController.Run',
      fromSymbolId: 'sym:B.Exec',
      path: 'App/Service/OrderService.cs',
      line: 42,
      kind: 'references',
      count: 1,
    }]);
  });

  it('沒有 cycleBreaks 行號紀錄的循環邊會優先列出方法層級的實際呼叫與檔案行號', () => {
    const detail = buildDependencyDetails(buildFixtureReport(), LEVEL, formatEdgeSelectionId('folder:Controllers', 'folder:Service'));

    expect(detail?.inCycle).toBe(true);
    expect(detail?.sites).toEqual([{
      key: 'sym:sym:A.Run->sym:B.Exec:calls',
      fromGroup: 'OrderController',
      fromLabel: 'OrderController.Run',
      toLabel: 'OrderService.Exec',
      fromSymbolId: 'sym:A.Run',
      fromClassKey: 'cs:App.Controllers.OrderController',
      toClassKey: 'cs:App.Service.OrderService',
      path: 'App/Controllers/OrderController.cs',
      line: 10,
      endLine: 18,
      kind: 'calls',
      count: 1,
    }]);
  });

  it('點整個循環框或循環標籤時同時列出閉環路徑與雙方互相引用的方法', () => {
    const detail = buildDependencyDetails(buildFixtureReport(), LEVEL, formatCycleSelectionId(0, 'folder:Service'));

    expect(detail?.mode).toBe('cycle');
    expect(detail?.cycleLoop.map((step) => step.name)).toEqual(['Service', 'Controllers', 'Service']);
    expect(detail?.cycleMembers.map((member) => member.name)).toEqual(['Controllers', 'Service']);
    expect(detail?.cycleEdges.map((edge) => `${edge.fromName}->${edge.toName}:${edge.count}:${edge.onLoop}`)).toEqual(['Service->Controllers:1:true', 'Controllers->Service:3:true']);
    expect(detail?.cycleEdges[0]?.sites[0]?.fromLabel).toBe('OrderService.Exec');
    expect(detail?.cycleEdges[0]?.sites[0]?.toLabel).toBe('OrderController.Run');
    expect(detail?.cycleEdges[1]?.sites[0]?.fromLabel).toBe('OrderController.Run');
    expect(detail?.cycleEdges[1]?.sites[0]?.toLabel).toBe('OrderService.Exec');
  });
});
