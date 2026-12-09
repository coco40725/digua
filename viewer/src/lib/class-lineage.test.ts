import { describe, expect, it } from 'vitest';
import { mapClassLineage } from './class-lineage';
import type { SystemMap } from './report-model';

const cls = (key: string, uses: { target: string; kind: string }[] = []) => ({ key, name: key.split('.').at(-1) ?? key, path: '', members: [], uses });

describe('卡片上的繼承關係', () => {
  it('覆寫寫成 extends 父類別，實作寫成 implements 介面，一般呼叫不算', () => {
    const map = {
      projects: [{ name: 'Repositories', path: '', region: 'backend', modules: [{ name: 'Mcp', classes: [
        cls('cs:Repositories.Mcp.IMcpOperationHandler', [{ target: 'class:cs:Repositories.Mcp.McpOperationHandler`1', kind: 'implements' }]),
        cls('cs:Repositories.Mcp.McpOperationHandler`1', [{ target: 'class:cs:Repositories.Mcp.Handlers.UpdateAdGroupByDailyMaxCostHandler', kind: 'overrides' }]),
        cls('cs:Repositories.Mcp.Handlers.UpdateAdGroupByDailyMaxCostHandler', [{ target: 'class:cs:Repositories.Mcp.McpOperationHandler`1', kind: 'calls' }]),
      ] }] }],
      links: [], entrypoints: [],
    } as unknown as SystemMap;
    const lineage = mapClassLineage(map);

    expect(lineage.get('cs:Repositories.Mcp.Handlers.UpdateAdGroupByDailyMaxCostHandler')).toBe('extends McpOperationHandler<T>');
    expect(lineage.get('cs:Repositories.Mcp.McpOperationHandler`1')).toBe('implements IMcpOperationHandler');
    expect(lineage.has('cs:Repositories.Mcp.IMcpOperationHandler')).toBe(false);
  });
});
