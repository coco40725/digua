import { describe, expect, it } from 'vitest';
import type { ViewData } from '../view-data/view-data';
import { mapClassLineage } from './class-lineage';

describe('卡片上的繼承關係', () => {
  it('把 lineage 的類別 key 寫成型別名，同名只寫一次，extends 在 implements 前面', () => {
    const report = {
      architecture: {
        map: { projects: [], links: [] },
        lineage: {
          'cs:Repositories.Mcp.Handlers.UpdateHandler': { extends: ['cs:Repositories.Mcp.McpOperationHandler`1'], implements: ['cs:A.IDisposable', 'cs:B.IDisposable'] },
          'cs:Repositories.Mcp.McpOperationHandler`1': { implements: ['cs:Repositories.Mcp.IMcpOperationHandler'] },
        },
      },
    } as unknown as ViewData;
    const lineage = mapClassLineage(report);

    expect(lineage.get('cs:Repositories.Mcp.Handlers.UpdateHandler')).toBe('extends McpOperationHandler<T> · implements IDisposable');
    expect(lineage.get('cs:Repositories.Mcp.McpOperationHandler`1')).toBe('implements IMcpOperationHandler');
    expect(lineage.has('cs:Repositories.Mcp.IMcpOperationHandler')).toBe(false);
  });
});
